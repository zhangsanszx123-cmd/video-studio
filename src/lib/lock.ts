const locks: Map<string, Promise<unknown>> = ((globalThis as { __videoStudioLocks?: Map<string, Promise<unknown>> }).__videoStudioLocks ??= new Map());

/** Serialises async work per key within this process; pinned to globalThis so every route bundle shares one queue. */
export function withLock<T>(key: string, task: () => Promise<T>): Promise<T> {
  const run = (locks.get(key) ?? Promise.resolve()).catch(() => {}).then(task);
  const tail = run.catch(() => {});
  locks.set(key, tail);
  tail.then(() => { if (locks.get(key) === tail) locks.delete(key); });
  return run;
}
