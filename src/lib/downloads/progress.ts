/** Keeps the resume position of downloads while watching them. */
import type { PlayerState, Reporter } from "@/lib/jellyfin/progress";
import { saveDownloadProgress } from "./commands";

/** Jellyfin's default limits for resuming and for counting as watched. */
const MIN_RESUME = 0.05;
const MAX_RESUME = 0.9;

export function watchedState(positionTicks: number, runtimeTicks: number, played: boolean) {
  const position = Math.max(0, Math.round(positionTicks));
  if (!runtimeTicks) return { positionTicks: position, played };
  if (position >= runtimeTicks * MAX_RESUME) return { positionTicks: 0, played: true };
  if (position < runtimeTicks * MIN_RESUME) return { positionTicks: 0, played };
  return { positionTicks: position, played };
}

/** Writes happen in order; synchronization waits for them. */
let saves: Promise<unknown> = Promise.resolve();
export const pendingSaves = () => saves;

export function createLocalReporter(
  downloadId: string,
  runtimeTicks: number,
  wasPlayed: boolean,
): Reporter {
  let started = false;
  let stopped = false;
  let played = wasPlayed;

  const save = (state: PlayerState) => {
    const next = watchedState(state.positionTicks, runtimeTicks, played);
    played = next.played;
    saves = saves
      .then(() => saveDownloadProgress(downloadId, next.positionTicks, next.played))
      .catch(() => {});
    return saves;
  };

  return {
    update(state) {
      if (stopped) return Promise.resolve();
      // Opening the video is not watching it: only record from then on.
      if (!started) {
        started = true;
        return Promise.resolve();
      }
      return save(state);
    },
    stop(state) {
      if (!started || stopped) return Promise.resolve();
      stopped = true;
      return save(state);
    },
    get started() {
      return started;
    },
  };
}
