/** Asks the server for a stream the device can play and describes it. */
import { chromecastProfile } from "@/lib/jellyfin/deviceProfile";
import { backdropRef, posterRef, type ImageRef } from "@/lib/jellyfin/images";
import { fetchItem, type Context } from "@/lib/jellyfin/items";
import { audioTracks, requestPlayback, type AudioTrack } from "@/lib/jellyfin/playback";
import type { PlayMethod } from "@/lib/jellyfin/playback";
import { fetchSegments, type Segment } from "@/lib/jellyfin/segments";
import type { CastKind } from "@/lib/store/uiStore";
import { resolveStyle, type SubtitleStyle } from "@/lib/utils/subtitleStyle";
import { titleOf } from "@/lib/utils/media";
import type { CastRequest } from "./commands";
import { textTrackStyle } from "./textStyle";

const TICKS_PER_SECOND = 10_000_000;

/** What the remote control shows and the progress reports need. */
export interface CastMedia {
  loadId: string;
  itemId: string;
  title: string;
  poster: ImageRef | null;
  backdrop: ImageRef | null;
  runtimeSeconds: number;
  audio: AudioTrack[];
  audioIndex: number | null;
  subtitles: { index: number; label: string }[];
  subtitleIndex: number | null;
  segments: Segment[];
  mediaSourceId: string;
  playSessionId: string | null;
  method: PlayMethod;
}

export interface CastOptions {
  /** Defaults to the saved resume position. */
  startSeconds?: number;
  audioIndex?: number;
  subtitleIndex?: number | null;
}

/** Track numbers of the protocol start at 1. */
export const trackId = (subtitleIndex: number | null) =>
  subtitleIndex === null ? null : subtitleIndex + 1;

export const castKind = (method: PlayMethod): CastKind =>
  method === "DirectPlay" ? "direct" : "converted";

/** Tells the relay to move the subtitle times; see `cast/relay.rs`. */
export const shiftedPath = (path: string, seconds: number) =>
  seconds
    ? `${path}${path.includes("?") ? "&" : "?"}velumShiftMs=${Math.round(seconds * 1000)}`
    : path;

export async function prepareCast(
  context: Context,
  itemId: string,
  options: CastOptions,
  style: SubtitleStyle,
  offsets: Record<CastKind, number>,
): Promise<{ media: CastMedia; request: CastRequest }> {
  const item = await fetchItem(context, itemId);
  const playback = await requestPlayback(context, itemId, {
    // The whole video is loaded and the device seeks to the starting point.
    startTicks: 0,
    directPlay: true,
    audioIndex: options.audioIndex,
    profile: chromecastProfile(),
  });
  if (playback.method !== "DirectPlay" && !playback.hls) {
    throw { kind: "unplayable", message: playback.method };
  }
  const startSeconds =
    options.startSeconds ?? (item.UserData?.PlaybackPositionTicks ?? 0) / TICKS_PER_SECOND;
  const subtitleIndex =
    playback.subtitles.find((s) => s.index === options.subtitleIndex)?.index ?? null;
  const title = [titleOf(item), item.SeriesName && item.Name].filter(Boolean).join(" · ");
  const mediaSourceId = playback.source.Id ?? itemId;
  const loadId = crypto.randomUUID();

  return {
    media: {
      loadId,
      itemId,
      title,
      poster: posterRef(item),
      backdrop: backdropRef(item),
      runtimeSeconds: (item.RunTimeTicks ?? 0) / TICKS_PER_SECOND,
      audio: audioTracks(playback.source),
      audioIndex: playback.audioIndex,
      subtitles: playback.subtitles.map(({ index, label }) => ({ index, label })),
      subtitleIndex,
      segments: await fetchSegments(context, item),
      mediaSourceId,
      playSessionId: playback.playSessionId,
      method: playback.method,
    },
    request: {
      loadId,
      itemId,
      mediaSourceId,
      playSessionId: playback.playSessionId,
      path: playback.path,
      hls: playback.hls,
      container: playback.source.Container ?? null,
      title,
      startSeconds,
      // Only the one in use: the device downloads every track it is told about
      // before it starts, and a film may have dozens. Another one is asked for
      // by loading again, as the audio is.
      subtitles: playback.subtitles
        .filter((s) => s.index === subtitleIndex)
        .map((s) => ({
        id: trackId(s.index)!,
        path: shiftedPath(s.path, offsets[castKind(playback.method)]),
        name: s.label,
        language: s.language,
      })),
      activeSubtitle: trackId(subtitleIndex),
      textStyle: textTrackStyle(resolveStyle(style)),
    },
  };
}
