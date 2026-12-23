/**
 * Asks for the same answer in up to two ways and takes the first that arrives.
 *
 * On a live call a stuck request is worse than a second one. The backup starts
 * when the first attempt fails or has said nothing for `delayMs`, so it costs
 * nothing on a normal turn.
 */
export function withBackup<T>(first: () => Promise<T>, backup: () => Promise<T>, delayMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let backupStarted = false;
    let failures = 0;
    const settle = (attempt: Promise<T>) =>
      attempt.then(
        (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        (error) => {
          failures += 1;
          startBackup();
          if (failures === 2) reject(error);
        }
      );
    const startBackup = () => {
      if (backupStarted) return;
      backupStarted = true;
      clearTimeout(timer);
      void settle(backup());
    };
    const timer = setTimeout(startBackup, delayMs);
    void settle(first());
  });
}
