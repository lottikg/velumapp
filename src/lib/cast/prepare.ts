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
import { variantId, variantOffsets } from "./subtitleSync";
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
  /** Time shifts of the subtitle in use that the device has; empty without one. */
  subtitleOffsets: number[];
  segments: Segment[];
  mediaSourceId: string;
  playSessionId: string | null;
  method: PlayMethod;
  /** Set when the video comes from a download, played from the disk. */
  downloadId: string | null;
  /** Poster of a download, which is on the disk and not on the server. */
  posterSrc: string | null;
  /** Whether a download was already watched, for its local progress. */
  played: boolean;
}

export interface CastOptions {
  /** Defaults to the saved resume position. */
  startSeconds?: number;
  audioIndex?: number;
  subtitleIndex?: number | null;
}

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
  const savedOffset = offsets[castKind(playback.method)];
  // Switching tracks makes the device reload an HLS stream and the audio comes back out of
  // sync, so a converted film gets only the shift in use and loads again to adjust it.
  const subtitleOffsets =
    subtitleIndex === null
      ? []
      : castKind(playback.method) === "direct"
        ? variantOffsets(savedOffset)
        : [savedOffset];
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
      subtitleOffsets,
      segments: await fetchSegments(context, item),
      mediaSourceId,
      playSessionId: playback.playSessionId,
      method: playback.method,
      downloadId: null,
      posterSrc: null,
      played: false,
    },
    request: {
      loadId,
      itemId,
      mediaSourceId,
      playSessionId: playback.playSessionId,
      // The server makes the video again instead of copying it: a copied one reaches the Chromecast
      // with the audio about a second out of sync (see docs/ARCHITECTURE.md).
      path: playback.hls ? `${playback.path}&AllowVideoStreamCopy=false` : playback.path,
      hls: playback.hls,
      container: playback.source.Container ?? null,
      title,
      startSeconds,
      // Only the one in use, so the device does not download every track of a film before it
      // starts. Another one is asked for by loading again, as the audio is. The one in use comes
      // in a few time shifts around the saved one (original files only), so that adjusting the sync
      // is a change of the active track and does not reload the video (the relay keeps one copy
      // of the file).
      subtitles: playback.subtitles
        .filter((s) => s.index === subtitleIndex)
        .flatMap((s) =>
          subtitleOffsets.map((offset) => ({
            id: variantId(s.index, offset),
            path: shiftedPath(s.path, offset),
            name: s.label,
            language: s.language,
          })),
        ),
      activeSubtitle: subtitleIndex === null ? null : variantId(subtitleIndex, savedOffset),
      textStyle: textTrackStyle(resolveStyle(style)),
    },
  };
}
