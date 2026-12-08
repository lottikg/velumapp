import { getSessionApi } from "@jellyfin/sdk/lib/utils/api/session-api";
import type { PlayMethod } from "@jellyfin/sdk/lib/generated-client/models/play-method";
import type { Context } from "./items";

export interface ReportTarget {
  itemId: string;
  mediaSourceId: string;
  playSessionId: string | null;
  method: PlayMethod;
}

export interface PlayerState {
  positionTicks: number;
  paused: boolean;
  muted: boolean;
  volume: number;
  audioIndex: number | null;
  subtitleIndex: number | null;
}

/** Where playback progress goes: the server, or a download's local record. */
export interface Reporter {
  update: (state: PlayerState) => Promise<unknown>;
  stop: (state: PlayerState) => Promise<unknown>;
  readonly started: boolean;
}

/** Reports are sent one at a time, so a stop never overtakes a later start. */
let queue: Promise<unknown> = Promise.resolve();

/**
 * Keeps the server's resume position and watched state up to date for one
 * stream. Nothing is sent until playback really started: a stop without prior
 * playback would overwrite the saved position.
 */
export function createReporter(context: Context, target: ReportTarget) {
  const session = () => getSessionApi(context.api);
  let started = false;
  let stopped = false;

  const body = (state: PlayerState) => ({
    ItemId: target.itemId,
    MediaSourceId: target.mediaSourceId,
    PlaySessionId: target.playSessionId ?? undefined,
    PlayMethod: target.method,
    CanSeek: true,
    // Always present: the server treats a missing position as "watched".
    PositionTicks: Math.max(0, Math.round(state.positionTicks)),
    IsPaused: state.paused,
    IsMuted: state.muted,
    VolumeLevel: Math.round(state.volume * 100),
    AudioStreamIndex: state.audioIndex ?? undefined,
    SubtitleStreamIndex: state.subtitleIndex ?? -1,
  });

  // A failed report must not disturb playback; the next one catches up.
  const send = (request: () => Promise<unknown>) => {
    const sent = queue.then(request).then(
      () => undefined,
      () => undefined,
    );
    queue = sent;
    return sent;
  };

  return {
    /** Starts the session the first time, then reports progress. */
    update(state: PlayerState) {
      if (stopped) return Promise.resolve();
      const info = body(state);
      if (!started) {
        started = true;
        return send(() => session().reportPlaybackStart({ playbackStartInfo: info }));
      }
      return send(() => session().reportPlaybackProgress({ playbackProgressInfo: info }));
    },
    stop(state: PlayerState) {
      if (!started || stopped) return Promise.resolve();
      stopped = true;
      const info = body(state);
      return send(() => session().reportPlaybackStopped({ playbackStopInfo: info }));
    },
    get started() {
      return started;
    },
  };
}
