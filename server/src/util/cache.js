const store = new Map();
const inflight = new Map();

/** Tiny TTL cache that also de-duplicates simultaneous identical requests. */
export async function cached(key, ttlMs, fn) {
  const hit = store.get(key);
  if (hit && hit.exp > Date.now()) return hit.val;
  if (inflight.has(key)) return inflight.get(key);
  const p = fn()
    .then((val) => {
      store.set(key, { val, exp: Date.now() + ttlMs });
      return val;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
