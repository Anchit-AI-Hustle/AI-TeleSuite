// Five wrong tries, then a 15-minute lock.
//
// Each try is CLAIMED before the PIN is checked, and only while the
// identifier is not locked. Checking first and counting afterwards lets a
// burst of parallel guesses all be checked before the lock lands.
//
// Where the count lives:
// - If an Upstash Redis REST endpoint is configured (UPSTASH_REDIS_REST_URL +
//   UPSTASH_REDIS_REST_TOKEN, or the Vercel KV names KV_REST_API_URL +
//   KV_REST_API_TOKEN), the claim is one Lua script there, so it is atomic
//   across every server instance.
// - Otherwise, when accounts have a Postgres database, one atomic upsert there.
//   Serverless hosts run many short-lived processes, so a count kept in one of
//   them would neither add up nor survive.
// - Otherwise (local development) it lives in this server process. The claim is synchronous, so it
//   is atomic within the process, but a serverless platform may run several
//   processes, each with its own count. See the PR notes.
import { neon } from '@neondatabase/serverless';
import { databaseUrl } from './users.ts';

export const MAX_TRIES = 5;
export const LOCK_MINUTES = 15;
export const LOCK_MS = LOCK_MINUTES * 60_000;

export type Claim =
  | { ok: true; tries: number }
  | { ok: false; lockedUntil: number };

export interface LockoutStore {
  /** Count one try, unless locked. Atomic. */
  claim(_id: string): Promise<Claim>;
  /** Lock for LOCK_MS (unless already locked) and clear the count. Returns when the lock ends. */
  lock(_id: string): Promise<number>;
  /** A right PIN: clear the count. */
  reset(_id: string): Promise<void>;
}

// ---- in-process ---------------------------------------------------------
type Entry = { tries: number; lockedUntil: number };

export function memoryStore(now: () => number = Date.now): LockoutStore {
  const map = new Map<string, Entry>();
  const get = (id: string): Entry => {
    let e = map.get(id);
    if (!e) { e = { tries: 0, lockedUntil: 0 }; map.set(id, e); }
    return e;
  };
  return {
    claim(id) {
      const e = get(id);
      if (e.lockedUntil > now()) return Promise.resolve({ ok: false, lockedUntil: e.lockedUntil });
      e.tries += 1;
      return Promise.resolve({ ok: true, tries: e.tries });
    },
    lock(id) {
      const e = get(id);
      if (!(e.lockedUntil > now())) e.lockedUntil = now() + LOCK_MS;
      e.tries = 0;
      return Promise.resolve(e.lockedUntil);
    },
    reset(id) {
      get(id).tries = 0;
      return Promise.resolve();
    },
  };
}

// ---- Upstash Redis over REST (no extra dependency) ------------------------
const CLAIM_LUA = `
local ttl = redis.call('PTTL', KEYS[2])
if ttl > 0 then return {0, ttl} end
return {redis.call('INCR', KEYS[1]), 0}`;
const LOCK_LUA = `
redis.call('SET', KEYS[2], '1', 'PX', ARGV[1], 'NX')
redis.call('DEL', KEYS[1])
return redis.call('PTTL', KEYS[2])`;

type FetchLike = (_url: string, _init: { method: string; headers: Record<string, string>; body: string; cache: 'no-store' }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export function upstashStore(url: string, token: string, fetchImpl: FetchLike = fetch, now: () => number = Date.now): LockoutStore {
  const keys = (id: string) => [`pin:tries:${id}`, `pin:lock:${id}`];
  async function cmd(args: (string | number)[]): Promise<unknown> {
    const res = await fetchImpl(url.replace(/\/+$/, ''), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args.map(String)),
      cache: 'no-store',
    });
    const body = (await res.json().catch(() => null)) as { result?: unknown; error?: string } | null;
    if (!res.ok || !body || body.error) throw new Error(`lockout store error (${res.status})`);
    return body.result;
  }
  return {
    async claim(id) {
      const [tries, lock] = keys(id);
      const r = await cmd(['EVAL', CLAIM_LUA, 2, tries, lock]);
      if (!Array.isArray(r) || r.length !== 2) throw new Error('lockout store: bad reply');
      const n = Number(r[0]);
      const ttl = Number(r[1]);
      if (n === 0) return { ok: false, lockedUntil: now() + ttl };
      return { ok: true, tries: n };
    },
    async lock(id) {
      const [tries, lock] = keys(id);
      const ttl = Number(await cmd(['EVAL', LOCK_LUA, 2, tries, lock, LOCK_MS]));
      return now() + (ttl > 0 ? ttl : LOCK_MS);
    },
    async reset(id) {
      await cmd(['DEL', keys(id)[0]]);
    },
  };
}

// ---- Postgres --------------------------------------------------------------
type Query = (_s: TemplateStringsArray, ..._v: unknown[]) => Promise<Record<string, unknown>[]>;

export function postgresStore(q: Query): LockoutStore {
  // Only the finished state is kept: a Worker may not wait on another request's query.
  let ready = false;
  const table = async () => {
    if (ready) return;
    await q`
      create table if not exists auth_lockouts (
        id text primary key,
        tries integer not null default 0,
        locked_until timestamptz not null default 'epoch',
        updated_at timestamptz not null default now()
      )
    `;
    ready = true;
  };
  return {
    async claim(id) {
      await table();
      // A count nobody has touched for a day starts again, so a few typos months
      // apart never add up to a lock.
      const [row] = await q`
        insert into auth_lockouts as l (id, tries) values (${id}, 1)
        on conflict (id) do update set
          tries = case
            when l.locked_until > now() then l.tries
            when l.updated_at < now() - interval '1 day' then 1
            else l.tries + 1
          end,
          updated_at = now()
        returning tries, locked_until > now() as locked, extract(epoch from locked_until) * 1000 as until_ms
      `;
      return row.locked ? { ok: false, lockedUntil: Number(row.until_ms) } : { ok: true, tries: Number(row.tries) };
    },
    async lock(id) {
      await table();
      const [row] = await q`
        insert into auth_lockouts as l (id, tries, locked_until)
        values (${id}, 0, now() + ${LOCK_MS} * interval '1 millisecond')
        on conflict (id) do update set
          tries = 0,
          locked_until = case when l.locked_until > now() then l.locked_until else excluded.locked_until end,
          updated_at = now()
        returning extract(epoch from locked_until) * 1000 as until_ms
      `;
      return Number(row.until_ms);
    },
    async reset(id) {
      await table();
      await q`update auth_lockouts set tries = 0 where id = ${id}`;
    },
  };
}

// ---- choose once per process ----------------------------------------------
let chosen: LockoutStore | null = null;
export function lockoutStore(): LockoutStore {
  if (chosen) return chosen;
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  const db = databaseUrl();
  if (url && token) chosen = upstashStore(url, token);
  else if (db) chosen = postgresStore(neon(db) as unknown as Query);
  else chosen = memoryStore();
  return chosen;
}

// ---- a rate cap, as opposed to a wrong-guess count -------------------------
/**
 * Let `max` claims through, then pause the identifier for LOCK_MS.
 *
 * A wrong-PIN count is cleared by the right PIN. A cap on sign-ups has nothing
 * that clears it, so the pause has to: lock() sets a lock that expires on its
 * own and deletes the count with it. Counting alone, without this, refuses the
 * identifier for as long as the count survives - which in Redis is forever.
 */
export async function claimCapped(
  store: LockoutStore,
  id: string,
  max: number
): Promise<{ ok: true } | { ok: false; lockedUntil: number }> {
  const claim = await store.claim(id);
  if (!claim.ok) return claim;
  if (claim.tries > max) return { ok: false, lockedUntil: await store.lock(id) };
  return { ok: true };
}

// ---- words ----------------------------------------------------------------
export function capMessage(lockedUntil: number, now: number = Date.now()): string {
  const mins = Math.max(1, Math.ceil((lockedUntil - now) / 60_000));
  return `Too many sign-ups from here. Try again in ${mins} ${mins === 1 ? 'minute' : 'minutes'}.`;
}

export function lockMessage(lockedUntil: number, now: number = Date.now()): string {
  const mins = Math.max(1, Math.ceil((lockedUntil - now) / 60_000));
  return `Too many wrong tries. Try again in ${mins} ${mins === 1 ? 'minute' : 'minutes'}.`;
}

export function wrongPinMessage(left: number): string {
  return `That PIN is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.`;
}
