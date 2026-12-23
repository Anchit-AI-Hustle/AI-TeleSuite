import type { NeonQueryFunction, NeonQueryPromise } from '@neondatabase/serverless';

// Table set-up, run once per version of the statements instead of once per
// server start (or, worse, once per request).
//
// `alter table` takes an exclusive lock even when it changes nothing, so running
// it on live traffic blocks other requests and can deadlock with them. Here a
// single cheap read decides whether there is anything to do, and when there is,
// an advisory lock makes servers that start together take turns.
//
// Nothing unfinished is shared between requests: a Cloudflare Worker may not
// wait on database work that a different request started. Only the fact that the
// set-up is complete is remembered.

type Sql = NeonQueryFunction<false, false>;
type Statement = NeonQueryPromise<false, false>;

const done = new Set<string>();
const LOCK_ID = 7_283_641; // any fixed number, as long as nothing else uses it

async function fingerprint(statements: Statement[]): Promise<string> {
  const text = JSON.stringify(statements.map((s) => s.queryData));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Make sure `statements` have been applied to the database behind `url`.
 * Changing a statement changes its fingerprint, so it is applied on the next
 * request after a deploy. Statements must be safe to run again.
 */
export async function ensureSchemaOnce(
  q: Sql,
  url: string,
  name: string,
  statements: (_q: Sql) => Statement[]
): Promise<void> {
  const key = `${name}|${url}`;
  if (done.has(key)) return;

  const list = statements(q);
  const print = await fingerprint(list);
  let applied = false;
  try {
    applied = (await q`select 1 from ats_schema_applied where name=${name} and fingerprint=${print}`).length > 0;
  } catch (e) {
    // 42P01: the marker table is not there yet. Anything else is a real failure.
    if ((e as { code?: string })?.code !== '42P01') throw e;
  }
  for (let attempt = 1; !applied; attempt++) {
    try {
      await q.transaction([
        q`select pg_advisory_xact_lock(${LOCK_ID})`,
        q`create table if not exists ats_schema_applied (
          name text not null,
          fingerprint text not null,
          applied_at timestamptz not null default now(),
          primary key (name, fingerprint)
        )`,
        // Claimed before the work, in the same transaction. A server that waited
        // for the lock fails here instead of locking every table a second time.
        q`insert into ats_schema_applied (name, fingerprint) values (${name}, ${print})`,
        ...list,
      ]);
      applied = true;
    } catch (e) {
      const { code, constraint } = (e ?? {}) as { code?: string; constraint?: string };
      if (code === '23505' && constraint === 'ats_schema_applied_pkey') applied = true; // another server did it
      else if (code !== '40P01' || attempt >= 3) throw e; // 40P01: deadlock with live traffic, safe to retry
    }
  }
  done.add(key);
}
