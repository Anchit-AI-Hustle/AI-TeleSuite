import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
<<<<<<< Updated upstream

// `registerHooks` landed in Node 22.15 and is not in every @types/node this repo
// can resolve, so its shape is declared here rather than imported. The guard
// below skips the test on a Node without it instead of failing the type check.
type ResolveContext = { parentURL?: string; conditions?: string[] };
type ResolveResult = { url: string; shortCircuit?: boolean };
type ResolveHook = (
  specifier: string,
  context: ResolveContext,
  nextResolve: (specifier: string, context: ResolveContext) => ResolveResult
) => ResolveResult;
type Registration = { deregister: () => void };
const registerHooks = (nodeModule as unknown as {
  registerHooks?: (hooks: { resolve: ResolveHook }) => Registration;
}).registerHooks;
=======
>>>>>>> Stashed changes
import { test } from 'node:test';

type ResolveHookContext = { parentURL?: string; [key: string]: unknown };
type ResolveHookResult = { url: string; shortCircuit?: boolean };
type RegisterHooksFn = (_hooks: {
  resolve: (
    _specifier: string,
    _context: ResolveHookContext,
    _nextResolve: (_specifier: string, _context: ResolveHookContext) => ResolveHookResult,
  ) => ResolveHookResult;
}) => { deregister: () => void };

const registerHooks = (nodeModule as unknown as { registerHooks: RegisterHooksFn }).registerHooks;

// A small hook harness models state, effect dependencies and batched renders
// without running the production app or making any network requests.
test('storage hydration does not re-fetch after writing state', async (t) => {
  if (!registerHooks) {
    t.skip('node:module registerHooks needs Node 22.15 or newer');
    return;
  }
  const values: unknown[] = [];
  const deps: (unknown[] | undefined)[] = [];
  let slot = 0;
  let pending: (() => void)[] = [];
  const listeners = new Map<string, (_event: { key: string; newValue: string }) => void>();
  const saved = new Map<string, string>();
  let reloads = 0;
  const browser = { localStorage: {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => { saved.set(k, v); },
  }, addEventListener: (name: string, cb: (_event: { key: string; newValue: string }) => void) => {
    listeners.set(name, cb);
  }, location: { reload: () => { reloads++; } } };
  const doc = { cookie: '' };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: browser });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: doc });
  const same = (previous: unknown[] | undefined, current: unknown[]) =>
    previous?.length === current.length && previous.every((x, i) => Object.is(x, current[i]));
  const hooks = {
    useState<T>(initial: T | (() => T)) {
      const index = slot++;
      if (!(index in values)) values[index] = typeof initial === 'function' ? (initial as () => T)() : initial;
      return [values[index], (value: T) => { values[index] = value; }];
    },
    useRef<T>(initial: T) { const index = slot++; return values[index] ??= { current: initial }; },
    useCallback<T>(callback: T, dependencies: unknown[]) {
      const index = slot++;
      if (!same(deps[index], dependencies)) { deps[index] = dependencies; values[index] = callback; }
      return values[index];
    },
    useEffect(callback: () => void, dependencies: unknown[]) {
      const index = slot++;
      if (!same(deps[index], dependencies)) { deps[index] = dependencies; pending.push(callback); }
    },
  };
  Object.defineProperty(globalThis, '__storageHarness', { configurable: true, value: hooks });
  const react = 'data:text/javascript,' + encodeURIComponent(
    'export const {useState,useRef,useCallback,useEffect}=globalThis.__storageHarness;'
  );
  const demo = new URL('../src/lib/demo.ts', import.meta.url).href;
  const registration = registerHooks({ resolve(specifier, context, nextResolve) {
    if (specifier === 'react') return { url: react, shortCircuit: true };
    if (specifier === '@/lib/demo') return { url: demo, shortCircuit: true };
    return nextResolve(specifier, context);
  } });
  try {
    const { useLocalStorage } = await import('../src/hooks/use-local-storage.ts');
    let requests = 0;
    function RenderHarness() {
      slot = 0;
      const [value, setValue] = useLocalStorage<number[]>('test', []);
      hooks.useEffect(() => { if (++requests === 1) setValue([1]); }, [setValue]);
      const effects = pending;
      pending = [];
      effects.forEach((run) => run());
      return { value, setValue };
    }

    const first = RenderHarness();
    const next = RenderHarness();
    assert.equal(requests, 1);
    assert.equal(next.setValue, first.setValue);
    assert.deepEqual(next.value, [1]);
    first.setValue((prev) => [...prev, 2]);
    first.setValue((prev) => [...prev, 3]);
    assert.deepEqual(RenderHarness().value, [1, 2, 3]);

    listeners.get('storage')?.({ key: 'test', newValue: '[4]' });
    first.setValue((prev) => [...prev, 5]);
    assert.deepEqual(RenderHarness().value, [4, 5]);
    assert.equal(requests, 1);

    doc.cookie = 'ats_demo=1';
    first.setValue([999]);
    assert.equal(reloads, 1);
    assert.deepEqual(RenderHarness().value, [4, 5]);
  } finally {
    registration.deregister();
    Reflect.deleteProperty(globalThis, '__storageHarness');
    Reflect.deleteProperty(globalThis, 'window');
    Reflect.deleteProperty(globalThis, 'document');
  }
});
