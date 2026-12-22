import assert from 'node:assert/strict';
import { test } from 'node:test';
import { claimStorage, pageStillOwns, startPage } from '../src/lib/storage-owner.ts';

function store(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    get length() { return map.size; },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

test('the next person on a shared computer does not see the last one, and nobody loses anything', () => {
  const s = store({ aiTeleSuiteActivityLog: 'calls of A', 'demo:aiTeleSuiteActivityLog': 'samples' });
  assert.equal(claimStorage(s, 'A'), false, 'data from before accounts were tracked stays with whoever is signed in');
  assert.equal(s.getItem('aiTeleSuiteActivityLog'), 'calls of A');

  assert.equal(claimStorage(s, 'B'), true);
  assert.equal(s.getItem('aiTeleSuiteActivityLog'), null);
  s.setItem('aiTeleSuiteActivityLog', 'calls of B');

  assert.equal(claimStorage(s, 'A'), true);
  assert.equal(s.getItem('aiTeleSuiteActivityLog'), 'calls of A');
  assert.equal(claimStorage(s, 'B'), true);
  assert.equal(s.getItem('aiTeleSuiteActivityLog'), 'calls of B');
  assert.equal(s.getItem('demo:aiTeleSuiteActivityLog'), 'samples');
  assert.equal(claimStorage(s, 'B'), false);
});

test('a page left open is told when another account takes over the browser', () => {
  const map = new Map<string, string>();
  const store = {
    get length() { return map.size; },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
  startPage(store);
  claimStorage(store, 'a');
  assert.ok(pageStillOwns(store), 'the first claim is this page\'s own');
  claimStorage(store, 'b');
  assert.ok(!pageStillOwns(store));
  startPage(store);
  assert.ok(pageStillOwns(store), 'and is fine again after a reload');
});
