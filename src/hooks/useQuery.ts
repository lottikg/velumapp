import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Context, Page } from "@/lib/jellyfin/items";
import { useAuthStore } from "@/lib/store/authStore";
import { dropStale, readCache, useCacheVersion, writeCache } from "@/lib/store/queryCache";
import { selectActiveServer, useServerStore } from "@/lib/store/serverStore";
import { toAppError, type AppError } from "@/lib/utils/errors";
import { useJellyfin } from "./useJellyfin";

/** What every library query needs. Only valid inside a signed-in session. */
export function useSession() {
  const api = useJellyfin();
  const userId = useAuthStore((s) => s.user?.id);
  const serverId = useServerStore((s) => selectActiveServer(s)?.id);
  if (!api || !userId || !serverId) throw new Error("no session");
  return { context: { api, userId } satisfies Context, serverId };
}

function handleError(error: unknown): AppError {
  const appError = toAppError(error);
  // The token was revoked while browsing: go through the sign-in flow. Only the
  // first of several failing queries may start it.
  const { status, restore } = useAuthStore.getState();
  if (appError.kind === "unauthorized" && status === "signedIn") void restore();
  return appError;
}

interface State<T> {
  key: string;
  data?: T;
  error: AppError | null;
}

/**
 * Loads data identified by `key`, showing a cached copy while it is fresh.
 * `key` must describe every input of `load`.
 */
export function useQuery<T>(key: string, load: (context: Context) => Promise<T>) {
  const { context, serverId } = useSession();
  const fullKey = `${serverId}|${context.userId}|${key}`;
  const [state, setState] = useState<State<T>>({ key: fullKey, error: null });
  const [attempt, setAttempt] = useState(0);
  const version = useCacheVersion();
  const latest = useRef({ load, context });
  latest.current = { load, context };

  useEffect(() => {
    let cancelled = false;
    const cached = readCache<T>(fullKey);
    if (cached && !cached.stale && attempt === 0) return;
    setState({ key: fullKey, data: cached?.value, error: null });
    latest.current
      .load(latest.current.context)
      .then((data) => {
        writeCache(fullKey, data);
        if (!cancelled) setState({ key: fullKey, data, error: null });
      })
      .catch((error) => {
        if (!cancelled) setState({ key: fullKey, data: cached?.value, error: handleError(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [fullKey, attempt, version]);

  const current = state.key === fullKey ? state : undefined;
  const data = current?.data ?? readCache<T>(fullKey)?.value;
  const error = current?.error ?? null;
  return {
    data,
    error,
    loading: data === undefined && !error,
    retry: useCallback(() => setAttempt((n) => n + 1), []),
  };
}

export const PAGE_SIZE = 60;
/** Most items a refresh of a long list loads at once. */
const MAX_REFRESH = 600;

/** Like `useQuery`, for lists loaded page by page as the user scrolls. */
export function usePagedQuery(
  key: string,
  load: (context: Context, startIndex: number, limit: number) => Promise<Page>,
) {
  const { context, serverId } = useSession();
  const fullKey = `${serverId}|${context.userId}|pages|${key}`;
  const [, setVersion] = useState(0);
  const [failure, setFailure] = useState<{ key: string; error: AppError } | null>(null);
  const pending = useRef<string | null>(null);

  // Staleness is only checked when the list is opened, so a list being read
  // never resets under the user.
  useMemo(() => dropStale(fullKey), [fullKey]);
  const data = readCache<Page>(fullKey)?.value;
  const error = failure?.key === fullKey ? failure.error : null;
  const hasMore = !data || data.items.length < data.total;

  const loadMore = () => {
    if (pending.current === fullKey || !hasMore) return;
    pending.current = fullKey;
    setFailure(null);
    const previous = data?.items ?? [];
    load(context, previous.length, PAGE_SIZE)
      .then((next) => {
        const items = [...previous, ...next.items];
        // An empty page ends the list even if the reported total disagrees.
        writeCache(fullKey, { items, total: next.items.length ? next.total : items.length });
      })
      .catch((e) => setFailure({ key: fullKey, error: handleError(e) }))
      .finally(() => {
        if (pending.current === fullKey) pending.current = null;
        setVersion((n) => n + 1);
      });
  };

  // The list changed on the server: reload what is shown, in place.
  const version = useCacheVersion();
  const latest = useRef({ load, context });
  latest.current = { load, context };
  useEffect(() => {
    const cached = readCache<Page>(fullKey);
    if (!version || !cached?.stale || pending.current === fullKey) return;
    pending.current = fullKey;
    const size = Math.min(Math.max(cached.value.items.length, PAGE_SIZE), MAX_REFRESH);
    latest.current
      .load(latest.current.context, 0, size)
      .then((next) => writeCache(fullKey, { items: next.items, total: next.total }))
      // The old list stays; the next change tries again.
      .catch(() => {})
      .finally(() => {
        if (pending.current === fullKey) pending.current = null;
        setVersion((n) => n + 1);
      });
  }, [version, fullKey]);

  const first = useRef(loadMore);
  first.current = loadMore;
  useEffect(() => {
    if (!readCache(fullKey)) first.current();
  }, [fullKey]);

  return { items: data?.items, total: data?.total, error, hasMore, loadMore };
}
