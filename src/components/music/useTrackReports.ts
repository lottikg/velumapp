import { useRef, type RefObject } from "react";
import { createReporter, type ReportTarget, type PlayerState } from "@/lib/jellyfin/progress";
import type { Context } from "@/lib/jellyfin/items";
import { useUiStore } from "@/lib/store/uiStore";

const INTERVAL_MS = 10_000;
const TICKS_PER_SECOND = 10_000_000;

/**
 * Tells the server what is being listened to, which feeds its play counts and
 * history. A report session starts when sound does and ends with the track.
 */
export function useTrackReports(audio: RefObject<HTMLAudioElement | null>) {
  const session = useRef<{
    context: Context;
    target: ReportTarget;
    reporter: ReturnType<typeof createReporter> | null;
    sentAt: number;
  } | null>(null);

  const state = (): PlayerState => {
    const element = audio.current!;
    const { volume, muted } = useUiStore.getState();
    return {
      positionTicks: element.currentTime * TICKS_PER_SECOND,
      paused: element.paused,
      muted,
      volume,
      audioIndex: null,
      subtitleIndex: null,
    };
  };

  const send = () => {
    const current = session.current;
    if (!current?.reporter) return;
    current.sentAt = Date.now();
    void current.reporter.update(state());
  };

  const finish = () => {
    const current = session.current;
    if (!current?.reporter) return;
    void current.reporter.stop(state());
    // Playing the same track again is a new session.
    current.reporter = null;
  };

  return {
    /** A track was attached to the element. */
    load(context: Context, target: ReportTarget) {
      session.current = { context, target, reporter: null, sentAt: 0 };
    },
    /** It is about to be removed. */
    unload() {
      finish();
      session.current = null;
    },
    playing() {
      const current = session.current;
      if (!current) return;
      current.reporter ??= createReporter(current.context, current.target);
      send();
    },
    /** Pauses and jumps are told at once. */
    changed: send,
    tick() {
      if (session.current && Date.now() - session.current.sentAt >= INTERVAL_MS) send();
    },
    ended: finish,
  };
}
