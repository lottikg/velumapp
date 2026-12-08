import { useCallback, useEffect, useState } from "react";
import {
  closeStream,
  openStream,
  requestPlayback,
  type Playback,
} from "@/lib/jellyfin/playback";
import { toAppError, type AppError } from "@/lib/utils/errors";
import { useSession } from "./useQuery";

export interface ActivePlayback extends Playback {
  baseUrl: string;
}

/**
 * Prepares the stream of an item and releases it on exit. If direct play fails
 * in the webview, `fallback` asks the server for a converted stream.
 */
export function usePlayer(itemId: string, startTicks: number | null) {
  const { context, serverId } = useSession();
  const { userId } = context;
  const [playback, setPlayback] = useState<ActivePlayback | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const [directPlay, setDirectPlay] = useState(true);
  const [audioIndex, setAudioIndex] = useState<number>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (startTicks === null) return;
    let cancelled = false;
    let release: (() => void) | undefined;
    setPlayback(null);
    setError(null);

    void (async () => {
      try {
        const info = await requestPlayback(context, itemId, {
          startTicks,
          directPlay,
          audioIndex,
        });
        if (cancelled) return;
        const stream = await openStream(serverId, userId);
        release = () => void closeStream(stream.sessionId, info.playSessionId).catch(() => {});
        if (cancelled) release();
        else setPlayback({ ...info, baseUrl: stream.baseUrl });
      } catch (e) {
        if (!cancelled) setError(toAppError(e));
      }
    })();

    return () => {
      cancelled = true;
      release?.();
    };
    // `context` is rebuilt on every render; its parts are listed instead.
  }, [itemId, startTicks, directPlay, audioIndex, attempt, serverId, userId]);

  return {
    playback,
    error,
    canFallback: directPlay,
    /** Requests a new stream carrying the given audio track. */
    selectAudio: setAudioIndex,
    fallback: useCallback(() => setDirectPlay(false), []),
    fail: useCallback((e: AppError) => setError(e), []),
    retry: useCallback(() => setAttempt((n) => n + 1), []),
  };
}
