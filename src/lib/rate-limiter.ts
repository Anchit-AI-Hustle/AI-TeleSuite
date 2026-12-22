/**
 * Rate limiter with persistent distributed backends (Upstash Redis REST or Neon Postgres)
 * and graceful in-memory fallback for local development / unit tests.
 */

import { neon } from '@neondatabase/serverless';
import { databaseUrl } from '@/lib/auth/users';

export interface RateLimiterConfig {
  maxRequests: number;
  windowMs: number;
  identifier: string;
}

export interface RateLimitCheckResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
  backend?: 'upstash' | 'postgres' | 'memory';
}

const REDIS_RATE_LIMIT_LUA = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {current, ttl}`;

let pgTableReady: { url: string; promise: Promise<void> } | null = null;
let cleanupCounter = 0;

async function ensurePgRateLimitTable(url: string): Promise<void> {
  if (pgTableReady?.url === url) {
    return pgTableReady.promise;
  }
  const q = neon(url);
  const promise = (async () => {
    await q`
      create table if not exists ats_rate_limits (
        bucket_key text primary key,
        count integer not null default 0,
        expires_at timestamptz not null
      )
    `;
  })().catch((err) => {
    if (pgTableReady?.promise === promise) pgTableReady = null;
    throw err;
  });
  pgTableReady = { url, promise };
  return promise;
}

class RateLimiter {
  private timestamps: Map<string, number[]> = new Map();

  /**
   * Synchronous in-memory check (single-instance fallback).
   */
  check(config: RateLimiterConfig): RateLimitCheckResult {
    const { maxRequests, windowMs, identifier } = config;
    const now = Date.now();

    let stamps = this.timestamps.get(identifier) || [];
    stamps = stamps.filter((ts) => now - ts < windowMs);
    this.timestamps.set(identifier, stamps);

    const remaining = Math.max(0, maxRequests - stamps.length);
    const resetAt = stamps.length > 0 ? new Date(stamps[0] + windowMs) : new Date(now + windowMs);

    if (stamps.length >= maxRequests) {
      return { allowed: false, remaining: 0, resetAt, backend: 'memory' };
    }

    stamps.push(now);
    this.timestamps.set(identifier, stamps);

    return {
      allowed: true,
      remaining: Math.max(0, remaining - 1),
      resetAt,
      backend: 'memory',
    };
  }

  /**
   * Persistent distributed rate-limit check (Upstash Redis -> Neon Postgres -> memory fallback).
   * Counts strictly once per call.
   */
  async checkDistributed(config: RateLimiterConfig): Promise<RateLimitCheckResult> {
    const { maxRequests, windowMs, identifier } = config;
    const now = Date.now();
    const bucketId = Math.floor(now / windowMs);
    const bucketKey = `ats:rl:${identifier}:${bucketId}`;

    // 1. Prefer Upstash Redis / Vercel KV when configured
    const redisUrl = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
    const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
    if (redisUrl && redisToken) {
      try {
        const res = await fetch(redisUrl.replace(/\/+$/, ''), {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${redisToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(['EVAL', REDIS_RATE_LIMIT_LUA, '1', bucketKey, String(windowMs)]),
          cache: 'no-store',
        });
        const body = (await res.json().catch(() => null)) as { result?: unknown; error?: string } | null;
        if (res.ok && body && !body.error && Array.isArray(body.result) && body.result.length === 2) {
          const count = Number(body.result[0]);
          const ttl = Math.max(0, Number(body.result[1]));
          return {
            allowed: count <= maxRequests,
            remaining: Math.max(0, maxRequests - count),
            resetAt: new Date(now + (ttl > 0 ? ttl : windowMs)),
            backend: 'upstash',
          };
        }
      } catch (err) {
        console.warn('[RateLimiter] Upstash check failed, falling back:', err instanceof Error ? err.message : err);
      }
    }

    // 2. Fallback to Neon Postgres when DATABASE_URL is configured
    const dbUrl = databaseUrl();
    if (dbUrl) {
      try {
        await ensurePgRateLimitTable(dbUrl);
        const q = neon(dbUrl);
        const windowEnd = new Date((bucketId + 1) * windowMs).toISOString();
        const rows = (await q`
          insert into ats_rate_limits (bucket_key, count, expires_at)
          values (${bucketKey}, 1, ${windowEnd}::timestamptz)
          on conflict (bucket_key) do update set
            count = case
              when ats_rate_limits.expires_at <= now() then 1
              else ats_rate_limits.count + 1
            end,
            expires_at = case
              when ats_rate_limits.expires_at <= now() then excluded.expires_at
              else ats_rate_limits.expires_at
            end
          returning count, expires_at
        `) as Array<{ count: number; expires_at: string }>;

        cleanupCounter += 1;
        if (cleanupCounter % 50 === 0) {
          void q`delete from ats_rate_limits where expires_at < now()`.catch(() => undefined);
        }

        const row = rows[0];
        if (row) {
          const count = Number(row.count);
          return {
            allowed: count <= maxRequests,
            remaining: Math.max(0, maxRequests - count),
            resetAt: new Date(row.expires_at),
            backend: 'postgres',
          };
        }
      } catch (err) {
        console.warn('[RateLimiter] Postgres check failed, falling back to memory:', err instanceof Error ? err.message : err);
      }
    }

    // 3. In-memory fallback
    return this.check(config);
  }

  /**
   * Kept only for explicit legacy callers; prefer check/checkDistributed which already counts once.
   */
  incrementOnly(config: RateLimiterConfig): void {
    const { identifier } = config;
    const now = Date.now();
    const stamps = this.timestamps.get(identifier) || [];
    stamps.push(now);
    this.timestamps.set(identifier, stamps);
  }

  getStats(identifier: string, windowMs: number): { count: number; remaining: number } {
    const now = Date.now();
    const stamps = (this.timestamps.get(identifier) || []).filter((ts) => now - ts < windowMs);
    return {
      count: stamps.length,
      remaining: Math.max(0, stamps.length),
    };
  }

  async getDistributedStats(
    identifier: string,
    windowMs: number
  ): Promise<{ count: number; backend: 'upstash' | 'postgres' | 'memory' }> {
    const now = Date.now();
    const bucketId = Math.floor(now / windowMs);
    const bucketKey = `ats:rl:${identifier}:${bucketId}`;

    const redisUrl = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
    const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
    if (redisUrl && redisToken) {
      try {
        const res = await fetch(redisUrl.replace(/\/+$/, ''), {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${redisToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(['GET', bucketKey]),
          cache: 'no-store',
        });
        const body = (await res.json().catch(() => null)) as { result?: unknown } | null;
        if (res.ok && body) {
          return { count: Number(body.result || 0), backend: 'upstash' };
        }
      } catch {
        // Fallback below
      }
    }

    const dbUrl = databaseUrl();
    if (dbUrl) {
      try {
        await ensurePgRateLimitTable(dbUrl);
        const q = neon(dbUrl);
        const rows = (await q`
          select count from ats_rate_limits
          where bucket_key = ${bucketKey} and expires_at > now()
          limit 1
        `) as Array<{ count: number }>;
        return { count: rows[0] ? Number(rows[0].count) : 0, backend: 'postgres' };
      } catch {
        // Fallback below
      }
    }

    return { count: this.getStats(identifier, windowMs).count, backend: 'memory' };
  }

  reset(identifier?: string): void {
    if (identifier) {
      this.timestamps.delete(identifier);
    } else {
      this.timestamps.clear();
    }
  }
}

export const rateLimiter = new RateLimiter();

export const RATE_LIMITS = {
  EXPENSIVE: {
    maxRequests: parseInt(process.env.MAX_EXPENSIVE_CALLS_PER_HOUR || '5', 10),
    windowMs: 60 * 60 * 1000,
  },
  // Call scoring is a core post-call operation. Keep its quota separate from
  // other expensive AI features so five unrelated jobs cannot disable MIS.
  CALL_SCORING: {
    maxRequests: parseInt(process.env.MAX_CALL_SCORING_PER_HOUR || '30', 10),
    windowMs: 60 * 60 * 1000,
  },
  CALL_SCORING_DAILY: {
    maxRequests: parseInt(process.env.MAX_CALL_SCORING_PER_DAY || '150', 10),
    windowMs: 24 * 60 * 60 * 1000,
  },
  MODERATE: {
    maxRequests: parseInt(process.env.MAX_MODERATE_CALLS_PER_HOUR || '20', 10),
    windowMs: 60 * 60 * 1000,
  },
  // One per spoken reply: matches the 120 turns an hour the voice agents allow,
  // or a call would go silent partway through.
  SPEECH: {
    maxRequests: Math.max(parseInt(process.env.MAX_MODERATE_CALLS_PER_HOUR || '20', 10), 120),
    windowMs: 60 * 60 * 1000,
  },
  LIGHT: {
    maxRequests: parseInt(process.env.MAX_LIGHT_CALLS_PER_HOUR || '100', 10),
    windowMs: 60 * 60 * 1000,
  },
} as const;
