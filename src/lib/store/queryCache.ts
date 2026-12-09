import { create } from "zustand";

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

/** Changes when cached data became outdated, so mounted screens reload it. */
export const useCacheVersion = create(() => 0);

/**
 * The library changed on the server (or a while passed): everything cached may
 * be outdated. What is on screen shows its old data until the new arrives.
 */
export function markLibraryStale() {
  for (const entry of entries.values()) entry.at = 0;
  useCacheVersion.setState((version) => version + 1, true);
}

/** After editing a playlist: its list, its page and its tracks are outdated. */
export function markPlaylistsStale() {
  for (const [key, entry] of entries) {
    if (/\|(pages\|playlists|tracks\||item\|)/.test(key)) entry.at = 0;
  }
  useCacheVersion.setState((version) => version + 1, true);
}

/** After playback: progress shown on these screens changed on the server. */
export function markPlaybackStale() {
  for (const [key, entry] of entries) {
    // Still shown while reloading, but no longer considered fresh.
    if (/\|(home|item|episodes)\|/.test(key)) entry.at = 0;
  }
  useCacheVersion.setState((version) => version + 1, true);
}
