/**
 * Combine this browser's cached records with the account's.
 *
 * `known` holds the ids that were already saved to the account before the list
 * was asked for. One of those missing from the list was deleted on another
 * device. A record that never reached the server is kept: this is its only copy.
 */
export function mergeServerRecords<T extends { id: string; synced?: boolean }>(
  local: T[],
  server: T[],
  known: ReadonlySet<string>,
  listCovers: (_item: T) => boolean = () => true
): T[] {
  const merged = new Map(server.map((item) => [item.id, { ...item, synced: true }]));
  for (const item of local) {
    if (merged.has(item.id) || (known.has(item.id) && listCovers(item))) continue;
    merged.set(item.id, item as T & { synced: boolean });
  }
  return Array.from(merged.values());
}
