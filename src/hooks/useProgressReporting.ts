import { useEffect, useRef, type RefObject } from "react";
import type { Reporter } from "@/lib/jellyfin/progress";
import type { ActivePlayback } from "./usePlayer";

const INTERVAL_MS = 10_000;
const TICKS_PER_SECOND = 10_000_000;

export type CreateReporter = (playback: ActivePlayback) => Reporter;

/** Mirrors what the video element does into a reporter. */
export function useProgressReporting(
  videoRef: RefObject<HTMLVideoElement | null>,
  createReporter: CreateReporter,
  playback: ActivePlayback,
  subtitleIndex: number | null,
) {
  const latest = useRef({ createReporter, subtitleIndex });
  latest.current = { createReporter, subtitleIndex };

  useEffect(() => {
    const video = videoRef.current!;
    const reporter = latest.current.createReporter(playback);
    // Remembered, because the element is already reset when the player closes.
    let position = 0;
    const state = () => ({
      positionTicks: position,
      paused: video.paused,
      muted: video.muted,
      volume: video.volume,
      audioIndex: playback.audioIndex,
      subtitleIndex: latest.current.subtitleIndex,
    });
    const track = () => {
      if (video.readyState > 0) position = video.currentTime * TICKS_PER_SECOND;
    };
    const update = () => {
      track();
      void reporter.update(state());
    };
    // Pauses and seeks before the first frame must not open the session.
    const updateIfStarted = () => reporter.started && update();

    video.addEventListener("timeupdate", track);
    video.addEventListener("playing", update);
    video.addEventListener("pause", updateIfStarted);
    video.addEventListener("seeked", updateIfStarted);
    const timer = setInterval(updateIfStarted, INTERVAL_MS);

    return () => {
      clearInterval(timer);
      video.removeEventListener("timeupdate", track);
      video.removeEventListener("playing", update);
      video.removeEventListener("pause", updateIfStarted);
      video.removeEventListener("seeked", updateIfStarted);
      void reporter.stop(state());
    };
  }, [videoRef, playback]);
}
