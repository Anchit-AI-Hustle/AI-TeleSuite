// One browser, several people: a sales floor shares computers. What the app
// caches in localStorage (calls, transcripts, knowledge base) belongs to the
// account that was signed in, so when a different account signs in, the previous
// one's keys are set aside under its own id and the new one's are put back.
// Nothing is deleted.
import { DEMO_PREFIX } from './demo.ts';

const OWNER_KEY = 'aiTeleSuiteStorageOwner';
const ACCOUNT_PREFIX = 'account:';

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
  return Boolean(owner);
}
