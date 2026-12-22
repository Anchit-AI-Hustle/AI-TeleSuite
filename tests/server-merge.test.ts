import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeServerRecords } from '../src/lib/server-merge.ts';
import { describeAiError } from '../src/lib/api/ai-error.ts';
import { fetchPublicUrl } from '../src/lib/security/public-url.ts';

const ids = (list: Array<{ id: string }>) => list.map((x) => x.id).sort();

test('a record deleted on another device goes, and one the server never had stays', () => {
  const local = [{ id: 'kept', synced: true }, { id: 'deleted', synced: true }, { id: 'unsaved' }, { id: 'justSaved', synced: true }];
  const merged = mergeServerRecords(local, [{ id: 'kept' }, { id: 'new' }], new Set(['kept', 'deleted']));
  assert.deepEqual(ids(merged), ['justSaved', 'kept', 'new', 'unsaved']);
  assert.equal(merged.find((x) => x.id === 'new')?.synced, true);
});

test('an empty server list still removes what was deleted', () => {
  assert.deepEqual(mergeServerRecords([{ id: 'a', synced: true }], [], new Set(['a'])), []);
});

test('a record older than a cut-off server list is not taken for deleted', () => {
  const merged = mergeServerRecords([{ id: 'old', synced: true }], [{ id: 'a' }], new Set(['old']), () => false);
  assert.deepEqual(ids(merged), ['a', 'old']);
});

test('a bad link is reported as a bad link, not as an AI fault', async () => {
  const error = await fetchPublicUrl('http://10.0.0.1/a').catch((e: unknown) => e);
  assert.deepEqual(describeAiError(error), { status: 422, message: 'The address must be a public https:// link.' });
});
