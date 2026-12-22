// One browser, several people: a sales floor shares computers. What the app
// caches in localStorage (calls, transcripts, knowledge base) belongs to the
// account that was signed in, so when a different account signs in, the previous
// one's keys are set aside under its own id and the new one's are put back.
// Nothing is deleted.
import { DEMO_PREFIX } from './demo.ts';

const OWNER_KEY = 'aiTeleSuiteStorageOwner';
const ACCOUNT_PREFIX = 'account:';

// The account this page was loaded for. Another tab can sign someone else in
// while this one still holds the first person's data in memory.
let pageOwner: string | null = null;

export function startPage(store: Pick<Storage, 'getItem'>): void {
  pageOwner = store.getItem(OWNER_KEY);
}

if (typeof window !== 'undefined') {
  try { startPage(window.localStorage); } catch { /* storage blocked: nothing is cached either */ }
}

export function pageStillOwns(store: Pick<Storage, 'getItem'>): boolean {
  return store.getItem(OWNER_KEY) === pageOwner;
}

/** True, and the page reloads, when what it holds in memory is no longer the signed-in person's. */
export function reloadIfNotOurs(): boolean {
  try {
    if (pageStillOwns(window.localStorage)) return false;
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

type Store = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>;

/**
 * Make this browser's app data belong to `userId`. True when it held another
 * account's data, in which case an open page must reload before it saves.
 */
export function claimStorage(store: Store, userId: string): boolean {
  const owner = store.getItem(OWNER_KEY);
  if (owner === userId) return false;
  if (owner) {
    const keys = Array.from({ length: store.length }, (_, i) => store.key(i)!).filter(Boolean);
    const move = (from: string, to: string) => {
      const value = store.getItem(from);
      store.removeItem(from); // first, so the move never needs room for two copies
      if (value === null) return;
      try { store.setItem(to, value); } catch { /* full: this is a cache, the account keeps its own copy */ }
    };
    for (const key of keys) {
      if (key === OWNER_KEY || key.startsWith(DEMO_PREFIX) || key.startsWith(ACCOUNT_PREFIX)) continue;
      move(key, `${ACCOUNT_PREFIX}${owner}:${key}`);
    }
    const mine = `${ACCOUNT_PREFIX}${userId}:`;
    for (const key of keys) if (key.startsWith(mine)) move(key, key.slice(mine.length));
  }
  store.setItem(OWNER_KEY, userId);
  if (!owner) pageOwner = userId;
  return Boolean(owner);
}
