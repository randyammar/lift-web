/**
 * Collects the keys requested within one short window and fetches them in a single call — a view with
 * seventy labels asks the gateway once for their configurations, not seventy times. Results are cached
 * for the session (cleared on logout via clearAll()).
 */
export function createBatcher<V>(fetchMany: (keys: string[]) => Promise<Record<string, V>>, windowMs = 10, maxBatch = 500) {
  const cache = new Map<string, Promise<V | null>>();
  let pending = new Map<string, { resolve: (v: V | null) => void; reject: (e: unknown) => void }>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    timer = null;
    const batch = pending;
    pending = new Map();
    const keys = Array.from(batch.keys());
    for (let i = 0; i < keys.length; i += maxBatch) {
      const slice = keys.slice(i, i + maxBatch);
      fetchMany(slice)
        .then((result) => {
          for (const k of slice) batch.get(k)!.resolve(result[k] ?? null);
        })
        .catch((err) => {
          for (const k of slice) {
            cache.delete(k); // allow a retry later
            batch.get(k)!.reject(err);
          }
        });
    }
  };

  const load = (key: string): Promise<V | null> => {
    const existing = cache.get(key);
    if (existing) return existing;
    const promise = new Promise<V | null>((resolve, reject) => {
      pending.set(key, { resolve, reject });
      if (!timer) timer = setTimeout(flush, windowMs);
    });
    cache.set(key, promise);
    return promise;
  };

  return {
    load,
    loadMany: (keys: string[]) => Promise.all(keys.map(load)),
    /** Synchronously known value (already resolved), or undefined. */
    clear: (key: string) => cache.delete(key),
    clearAll: () => cache.clear(),
  };
}
