import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef } from "react";
import { useSession } from "@/hooks/useQuery";
import { castCommand, castConnect, type CastStatus } from "@/lib/cast/commands";
import { createLocalReporter } from "@/lib/downloads/progress";
import { textTrackStyle } from "@/lib/cast/textStyle";
import { createReporter, type PlayerState, type Reporter } from "@/lib/jellyfin/progress";
import { segmentAt, type Segment } from "@/lib/jellyfin/segments";
import { isActive, useCastStore } from "@/lib/store/castStore";
import { markPlaybackStale } from "@/lib/store/queryCache";
import { useUiStore } from "@/lib/store/uiStore";
import { resolveStyle } from "@/lib/utils/subtitleStyle";

const INTERVAL_MS = 10_000;
const TICKS_PER_SECOND = 10_000_000;

/**
 * Lives as long as the session, on every screen: receives what the television
 * is doing, saves the progress and skips intros and credits.
 */
export function CastController() {
  const { context, serverId } = useSession();
  const deviceId = useCastStore((s) => s.device?.id);
  const status = useCastStore((s) => s.status);
  const media = useCastStore((s) => s.media);
  const autoSkip = useUiStore((s) => s.autoSkip);
  const style = useUiStore((s) => s.subtitleStyle);
  const latest = useRef(context);
  latest.current = context;

  useEffect(() => {
    const unlisten = listen<CastStatus>("cast-status", (event) =>
      useCastStore.getState().setStatus(event.payload),
    );
    return () => {
      void unlisten.then((stop) => stop()).catch(() => {});
      // Signing out or switching accounts ends the cast.
      useCastStore.getState().disconnect();
    };
  }, []);

  // Connecting leaves the television on the receiver's waiting screen. If it
  // cannot be opened now, playing something tries again.
  useEffect(() => {
    if (!deviceId) return;
    void castConnect(serverId, latest.current.userId, deviceId).catch(() => {});
  }, [deviceId, serverId]);

  const tracking = useRef<{
    loadId: string;
    reporter: Reporter;
    state: PlayerState;
    sentAt: number;
    paused: boolean;
  } | null>(null);

  const finish = () => {
    const current = tracking.current;
    tracking.current = null;
    if (current) void current.reporter.stop(current.state).then(markPlaybackStale);
  };

  useEffect(() => {
    // Replaced or disconnected.
    if (tracking.current && tracking.current.loadId !== media?.loadId) finish();
    if (!status || !media || status.loadId !== media.loadId) return;
    if (!isActive(status)) return finish();

    const state: PlayerState = {
      positionTicks: status.currentTime * TICKS_PER_SECOND,
      paused: status.state === "paused",
      muted: status.muted,
      volume: status.volume,
      audioIndex: media.audioIndex,
      subtitleIndex: media.subtitleIndex,
    };
    // Nothing is reported before the television actually plays.
    if (!tracking.current) {
      if (status.state !== "playing") return;
      // A download keeps its progress on the disk; it reaches the server when it can.
      const reporter = media.downloadId
        ? createLocalReporter(
            media.downloadId,
            media.runtimeSeconds * TICKS_PER_SECOND,
            media.played,
          )
        : createReporter(latest.current, {
            itemId: media.itemId,
            mediaSourceId: media.mediaSourceId,
            playSessionId: media.playSessionId,
            method: media.method,
          });
      tracking.current = { loadId: media.loadId, reporter, state, sentAt: 0, paused: false };
    }
    const current = tracking.current;
    current.state = state;
    if (state.paused !== current.paused || Date.now() - current.sentAt >= INTERVAL_MS) {
      current.sentAt = Date.now();
      current.paused = state.paused;
      void current.reporter.update(state);
    }
  }, [status, media]);
  useEffect(() => finish, []);

  // Each segment is skipped once, so going back plays it.
  const skipped = useRef(new Set<Segment>());
  useEffect(() => {
    if (!autoSkip || status?.state !== "playing" || !media) return;
    const segment = segmentAt(media.segments, status.currentTime);
    if (!segment || skipped.current.has(segment)) return;
    skipped.current.add(segment);
    void castCommand({ type: "seek", position: segment.end }).catch(() => {});
  }, [status, media, autoSkip]);

  useEffect(() => {
    if (!useCastStore.getState().media) return;
    void castCommand({ type: "textStyle", style: textTrackStyle(resolveStyle(style)) }).catch(
      () => {},
    );
  }, [style]);

  return null;
}
