import { fetchItem, type Context } from "@/lib/jellyfin/items";
import { chromecastProfile } from "@/lib/jellyfin/deviceProfile";
import { requestPlayback } from "@/lib/jellyfin/playback";
import { titleOf } from "@/lib/utils/media";
import { castPlay } from "./commands";

const TICKS_PER_SECOND = 10_000_000;

/** Asks the server for a stream the device can play, and sends it there. */
export async function startCast(
  context: Context,
  serverId: string,
  deviceId: string,
  itemId: string,
) {
  const item = await fetchItem(context, itemId);
  const startTicks = item.UserData?.PlaybackPositionTicks ?? 0;
  const playback = await requestPlayback(context, itemId, {
    // The whole video is loaded and the device seeks to the resume point.
    startTicks: 0,
    directPlay: true,
    profile: chromecastProfile(),
  });
  if (playback.method !== "DirectPlay" && !playback.hls) {
    throw { kind: "unplayable", message: playback.method };
  }
  await castPlay(serverId, context.userId, deviceId, {
    itemId,
    mediaSourceId: playback.source.Id ?? itemId,
    playSessionId: playback.playSessionId,
    path: playback.path,
    hls: playback.hls,
    container: playback.source.Container ?? null,
    title: [titleOf(item), item.SeriesName && item.Name].filter(Boolean).join(" · "),
    startSeconds: startTicks / TICKS_PER_SECOND,
  });
}
