/** In-memory cache that makes "back" navigation instant. Not persisted. */
const TTL_MS = 5 * 60 * 1000;
const MAX_ENTRIES = 100;
const entries = new Map<string, { value: unknown; at: number }>();

export function readCache<T>(key: string): { value: T; stale: boolean } | undefined {
  const entry = entries.get(key);
  return entry && { value: entry.value as T, stale: Date.now() - entry.at > TTL_MS };
}

export function writeCache(key: string, value: unknown, at = Date.now()) {
  entries.delete(key);
  entries.set(key, { value, at });
  const oldest = entries.keys().next().value;
  if (entries.size > MAX_ENTRIES && oldest !== undefined) entries.delete(oldest);
}

export function dropStale(key: string) {
  if (readCache(key)?.stale) entries.delete(key);
}

export const clearCache = () => entries.clear();
