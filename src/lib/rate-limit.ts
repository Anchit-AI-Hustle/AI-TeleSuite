// Per-client request limiter for the per-user API routes that a looping client
// can hammer. Free-plan friendly: it keeps its counters in this Worker isolate,
// so it costs no binding, no KV write and no database round trip.
//
// It is deliberately best-effort. Isolates are recycled and a client can land
// on a different one, so this is not a billing-grade quota; it exists to stop a
// runaway tab from spending the account's whole daily Worker allowance. The
// real fix for a loop is the client, and the client also backs off on 429.
import { NextResponse } from 'next/server';

type Bucket = { count: number; reset: number };

const buckets = new Map<string, Bucket>();
const MAX_KEYS = 5000;

export function clientKey(req: Request, scope: string): string {
  const h = req.headers;
  const ip =
    h.get('cf-connecting-ip') ||
    (h.get('x-forwarded-for') || '').split(',')[0].trim() ||
    'unknown';
  return `${scope}|${ip}`;
}

export function rateLimit(
  key: string,
  limit = 60,
  windowMs = 60_000
): { ok: boolean; retryAfter: number; remaining: number } {
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || now >= bucket.reset) {
    bucket = { count: 0, reset: now + windowMs };
    buckets.set(key, bucket);
    if (buckets.size > MAX_KEYS) {
      for (const [k, v] of buckets) if (now >= v.reset) buckets.delete(k);
    }
  }
  bucket.count += 1;
  return {
    ok: bucket.count <= limit,
    retryAfter: Math.max(1, Math.ceil((bucket.reset - now) / 1000)),
    remaining: Math.max(0, limit - bucket.count),
  };
}

export function rateLimited(retryAfter: number): NextResponse {
  return NextResponse.json(
    { error: 'rate_limited', retryAfter },
    {
      status: 429,
      headers: {
        'Retry-After': String(retryAfter),
        'Cache-Control': 'no-store',
        'X-RateLimit-Limit': '60',
        'X-RateLimit-Remaining': '0',
      },
    }
  );
}
