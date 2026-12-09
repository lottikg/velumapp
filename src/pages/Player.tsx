import { useCallback, useRef, useState } from "react";
import { useParams } from "react-router";
import { PlayerScreen } from "@/components/player/PlayerScreen";
import { usePlayer, type ActivePlayback } from "@/hooks/usePlayer";
import { useQuery, useSession } from "@/hooks/useQuery";
import { fetchItem } from "@/lib/jellyfin/items";
import { createReporter } from "@/lib/jellyfin/progress";
import { fetchSegments } from "@/lib/jellyfin/segments";
import { markPlaybackStale } from "@/lib/store/queryCache";
import { titleOf } from "@/lib/utils/media";

/** Online playback: the stream and the progress belong to the server. */
export default function Player() {
  const { id = "" } = useParams();
  const { context } = useSession();

  // Not cached: the resume position must be current.
  const [visit] = useState(() => Date.now());
  const item = useQuery(`play|${id}|${visit}`, (c) => fetchItem(c, id));
  // Fixed at the first load: reloading the item must not restart the stream.
  const initialTicks = useRef<number | null>(null);
  if (initialTicks.current === null && item.data) {
    initialTicks.current = item.data.UserData?.PlaybackPositionTicks ?? 0;
  }
  const startTicks = initialTicks.current;
  const player = usePlayer(id, startTicks);
  const loaded = item.data;
  const segments = useQuery(`segments|${id}|${loaded ? "ready" : "wait"}`, async (c) =>
    loaded ? fetchSegments(c, loaded) : [],
  );

  const report = useCallback(
    (playback: ActivePlayback) => {
      const reporter = createReporter(context, {
        itemId: id,
        mediaSourceId: playback.source.Id ?? id,
        playSessionId: playback.playSessionId,
        method: playback.method,
      });
      return {
        update: reporter.update,
        stop: (state) => reporter.stop(state).then(markPlaybackStale),
        get started() {
          return reporter.started;
        },
      } satisfies typeof reporter;
    },
    // `context` is rebuilt on every render; the reporter keeps the one it got.
    [id, context.userId],
  );

  return (
    <PlayerScreen
      title={
        loaded
          ? [titleOf(loaded), loaded.SeriesName && loaded.Name].filter(Boolean).join(" · ")
          : ""
      }
      playback={player.playback}
      startTicks={startTicks ?? 0}
      error={item.error ?? player.error}
      onRetry={item.error ? item.retry : player.retry}
      segments={segments.data ?? []}
      createReporter={report}
      onUnplayable={(detail) => {
        if (player.canFallback && player.playback?.method === "DirectPlay") player.fallback();
        else player.fail({ kind: "unplayable", message: detail });
      }}
      onSelectAudio={player.selectAudio}
      castItemId={id}
    />
  );
}
