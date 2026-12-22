import { useSyncExternalStore } from 'react';

const never = () => () => {};

/** False on the server and while hydrating, so browser-only checks cannot make the two renders differ. */
export function useHydrated(): boolean {
  return useSyncExternalStore(never, () => true, () => false);
}
