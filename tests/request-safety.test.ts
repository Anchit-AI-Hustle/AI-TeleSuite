import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

import { fetchPublicUrl, isSafePublicHttpsUrl } from '../src/lib/security/public-url.ts';
import { parseJson, readJsonObject } from '../src/lib/api/request.ts';
import { isUuid, optionalDate, optionalTimestamp } from '../src/lib/api/fields.ts';

test('private, loopback and credentialed addresses are refused in every spelling', () => {
  for (const url of [
    'http://example.com/a.mp3', 'https://localhost/a', 'https://127.0.0.1/a', 'https://2130706433/a',
    'https://0x7f.1/a', 'https://[::1]/a', 'https://[::ffff:127.0.0.1]/a', 'https://[fd00::1]/a',
    'https://[fe80::1]/a', 'https://10.1.2.3/a', 'https://172.20.0.1/a', 'https://192.168.1.1/a',
    'https://169.254.169.254/latest/meta-data', 'https://100.64.0.1/a', 'https://db.internal/a',
    'https://192.0.0.192/a', 'https://198.18.0.1/a', 'https://[2002:7f00:1::]/a', 'https://[2001:0:7f00:1::]/a',
    'https://localhost./a', 'https://intranet/a', 'https://user:pw@example.com/a', 'nonsense', '',
  ]) assert.equal(isSafePublicHttpsUrl(url), false, url);
  for (const url of ['https://example.com/a.mp3', 'https://8.8.8.8/a', 'https://[2606:4700::1111]/a', 'https://[2001:4860:4860::8888]/a', 'https://172.15.0.1/a'])
    assert.equal(isSafePublicHttpsUrl(url), true, url);
});

test('a redirect to a private address is refused before it is requested', async () => {
  const asked: string[] = [];
  const stub = (url: string) => {
    asked.push(url);
    return Promise.resolve(new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/' } }));
  };
  await assert.rejects(fetchPublicUrl('https://example.com/a', {}, stub), /public https/);
  assert.deepEqual(asked, ['https://example.com/a']);
});

test('credentials do not follow a redirect to another host', async () => {
  const seen: Array<unknown> = [];
  const stub = (url: string, init: RequestInit) => {
    seen.push(init.headers);
    return Promise.resolve(url.includes('one.example')
      ? new Response(null, { status: 302, headers: { location: 'https://two.example/x' } })
      : new Response('ok'));
  };
  await fetchPublicUrl('https://one.example/x', { headers: { Authorization: 'k' } }, stub);
  assert.deepEqual(seen, [{ Authorization: 'k' }, undefined]);
});

test('malformed and wrong-shape bodies are 400, not 500', async () => {
  const req = (body: string) => new Request('https://x.test', { method: 'POST', body });
  for (const body of ['{', '', '{}', 'null', '[]']) {
    const r = await parseJson(req(body), z.object({ a: z.string() }));
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.response.status, 400);
  }
  assert.equal((await readJsonObject(req('null'))).ok, false);
  assert.deepEqual(await parseJson(req('{"a":"b"}'), z.object({ a: z.string() })), { ok: true, data: { a: 'b' } });
});

test('dates: blanks mean none, impossible dates are refused, instants are exact', () => {
  for (const blank of ['', null, undefined]) {
    assert.equal(optionalDate.parse(blank), null);
    assert.equal(optionalTimestamp.parse(blank), null);
  }
  assert.equal(optionalDate.parse('2028-02-29'), '2028-02-29');
  assert.equal(optionalTimestamp.parse('2026-01-02T10:00:00+05:30'), '2026-01-02T04:30:00.000Z');
  for (const bad of ['2026-02-30', 'garbage', '2026']) assert.equal(optionalDate.safeParse(bad).success, false, bad);
  for (const bad of ['garbage', '2026-13-01', '5']) assert.equal(optionalTimestamp.safeParse(bad).success, false, bad);
  assert.equal(isUuid('abc'), false);
  assert.equal(isUuid('00000000-0000-4000-8000-000000000001'), true);
});

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sources(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []);
}

test('every anonymous SQL block is dollar-quoted, so one typo cannot take down the CRM', () => {
  for (const file of sources('src')) {
    const code = readFileSync(file, 'utf8');
    for (const m of code.matchAll(/\bDO (\$+)\s+BEGIN[\s\S]*?\bEND\s*(\$+)/g))
      assert.deepEqual([m[1], m[2]], ['$$', '$$'], file);
  }
});

test('no code prints any part of a key', () => {
  for (const file of [...sources('src'), 'scripts/check-env.js']) {
    const code = readFileSync(file, 'utf8');
    assert.doesNotMatch(code, /(?:apiKey|API_KEY|token|secret)\w*\.(?:substring|slice)\(0/i, file);
  }
});
