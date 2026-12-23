import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ensureSchemaOnce } from '../src/lib/db/schema-once.ts';

/** A stand-in for the Neon client that records what it is asked to run. */
function fakeDb(opts: { markerTable?: boolean; failOnce?: boolean; deadlocks?: number; staleReads?: boolean } = {}) {
  const applied = new Set<string>();
  let table = opts.markerTable ?? false;
  let fail = opts.failOnce ?? false;
  let deadlocks = opts.deadlocks ?? 0;
  const log: string[] = [];
  const q = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join('?');
    return {
      queryData: { strings: [...strings], values },
      then(ok: (_r: unknown[]) => void, bad: (_e: unknown) => void) {
        log.push('read');
        if (!table || opts.staleReads) return bad(Object.assign(new Error('no table'), { code: '42P01' }));
        ok(applied.has(values.join('|')) ? [{}] : []);
      },
      text,
    };
  };
  q.transaction = async (list: { text: string; queryData: { values: unknown[] } }[]) => {
    if (fail) { fail = false; throw new Error('database asleep'); }
    assert.match(list[0].text, /pg_advisory_xact_lock/, 'the lock comes first');
    assert.match(list[2].text, /insert into ats_schema_applied/, 'the claim comes before the work');
    if (deadlocks-- > 0) throw Object.assign(new Error('deadlock detected'), { code: '40P01' });
    const claim = list[2].queryData.values.join('|');
    if (applied.has(claim)) {
      log.push('already claimed');
      throw Object.assign(new Error('duplicate key'), { code: '23505', constraint: 'ats_schema_applied_pkey' });
    }
    log.push('setup');
    table = true;
    applied.add(claim);
  };
  return { q: q as never, log };
}

test('set-up runs once, then costs nothing', async () => {
  const { q, log } = fakeDb();
  for (let i = 0; i < 3; i++) await ensureSchemaOnce(q, 'db-a', 'crm', (s) => [s`create table a()`]);
  assert.deepEqual(log, ['read', 'setup']);
});

test('a server that starts later reads the marker and does not touch the tables', async () => {
  const { q, log } = fakeDb();
  await ensureSchemaOnce(q, 'db-b', 'one', (s) => [s`create table a()`]);
  log.length = 0;
  // Same name and statements under a different key: a new server's view.
  await ensureSchemaOnce(q, 'db-b-second-server', 'one', (s) => [s`create table a()`]);
  assert.deepEqual(log, ['read']);
});

test('changed statements are applied again', async () => {
  const { q, log } = fakeDb();
  await ensureSchemaOnce(q, 'db-c1', 'crm', (s) => [s`create table a()`]);
  await ensureSchemaOnce(q, 'db-c2', 'crm', (s) => [s`create table a()`, s`create table b()`]);
  assert.equal(log.filter((l) => l === 'setup').length, 2);
});

test('a failed set-up is reported and tried again', async () => {
  const { q, log } = fakeDb({ failOnce: true });
  const run = () => ensureSchemaOnce(q, 'db-d', 'crm', (s) => [s`create table a()`]);
  await assert.rejects(run, /asleep/);
  await run();
  assert.equal(log.at(-1), 'setup');
});

test('servers that start together set up once between them', async () => {
  // Every server looks before any of them has finished.
  const { q, log } = fakeDb({ staleReads: true });
  await Promise.all(['s1', 's2', 's3'].map((k) => ensureSchemaOnce(q, k, 'crm', (s) => [s`create table a()`])));
  assert.equal(log.filter((l) => l === 'setup').length, 1);
  assert.equal(log.filter((l) => l === 'already claimed').length, 2);
});

test('a deadlock with live traffic is retried, but not for ever', async () => {
  const brief = fakeDb({ deadlocks: 2 });
  await ensureSchemaOnce(brief.q, 'db-e', 'crm', (s) => [s`create table a()`]);
  assert.equal(brief.log.at(-1), 'setup');
  const stuck = fakeDb({ deadlocks: 9 });
  await assert.rejects(ensureSchemaOnce(stuck.q, 'db-f', 'crm', (s) => [s`create table a()`]), /deadlock/);
});

test('no request handler changes tables itself', () => {
  const files: string[] = [];
  (function walk(dir: string) {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith('.ts')) files.push(p);
    }
  })('src/app/api');
  const bad = files.filter((f) => /`\s*(create table|alter table|create (unique )?index)/i.test(readFileSync(f, 'utf8')));
  assert.deepEqual(bad, []);
});
