/** Casts a downloaded film: the computer serves the file from the disk. */
import { CAST_BITRATE } from "@/lib/jellyfin/deviceProfile";
import { nativeAudioIndex } from "@/lib/jellyfin/playback";
import { posterUrl } from "@/lib/downloads/commands";
import { downloadTitle } from "@/lib/downloads/format";
import type { Download } from "@/lib/downloads/types";
import type { CastKind } from "@/lib/store/uiStore";
import { resolveStyle, type SubtitleStyle } from "@/lib/utils/subtitleStyle";
import type { CastRequest } from "./commands";
import { shiftedPath, type CastMedia, type CastOptions } from "./prepare";
import { variantId, variantOffsets } from "./subtitleSync";
import { textTrackStyle } from "./textStyle";

const TICKS_PER_SECOND = 10_000_000;

/** Why a download cannot be sent to the television as it is. */
export type CastProblem = "notOriginal" | "container" | "video" | "audio";

const extensionOf = (file: string) => file.split(".").pop()?.toLowerCase() ?? "";

/**
 * The Chromecast plays what its profile (`chromecastProfile`) says: the file must already be
 * in that format, as nothing here converts it, unless the server made a version for it when it
 * was downloaded. `null` when it can be cast.
 */
export function castProblem(download: Download): CastProblem | null {
  if (download.music) return "notOriginal";
  // Made by the server for the Chromecast: nothing more to check.
  if (download.kind === "converted") return download.forTv ? null : "notOriginal";
  const extension = extensionOf(download.videoFile);
  const webm = extension === "webm";
  if (!webm && extension !== "mp4" && extension !== "m4v") return "container";

  const { source, audioIndex } = download.meta;
  const streams = source.MediaStreams ?? [];
  const video = streams.find((s) => s.Type === "Video");
  const codec = video?.Codec?.toLowerCase();
  if (!video || codec !== (webm ? "vp8" : "h264")) return "video";
  if (!webm) {
    const tooHeavy =
      (video.BitDepth ?? 8) > 8 || (video.Level ?? 0) > 41 || (video.Width ?? 0) > 1920;
    if (tooHeavy) return "video";
  }
  if ((source.Bitrate ?? 0) > CAST_BITRATE) return "video";

  // The device plays the track the file flags, and cannot be told another one.
  const heard = nativeAudioIndex(source);
  if (heard === null || (audioIndex !== null && audioIndex !== heard)) return "audio";
  const audio = streams.find((s) => s.Index === heard)?.Codec?.toLowerCase() ?? "";
  const accepted = webm ? ["vorbis", "opus"] : ["aac", "mp3"];
  return accepted.includes(audio) ? null : "audio";
}

export function prepareDownloadCast(
  download: Download,
  options: CastOptions,
  style: SubtitleStyle,
  offsets: Record<CastKind, number>,
): { media: CastMedia; request: CastRequest } {
  const hls = download.kind === "converted";
  const kind: CastKind = hls ? "converted" : "direct";
  const savedOffset = offsets[kind];
  const subtitle = download.subtitles.find((s) => s.index === options.subtitleIndex && s.file);
  const subtitleIndex = subtitle?.index ?? null;
  // Switching tracks makes the device reload an HLS stream, with the audio out of sync: there
  // only the shift in use is declared and adjusting it loads again.
  const subtitleOffsets = !subtitle ? [] : hls ? [savedOffset] : variantOffsets(savedOffset);
  const startSeconds = options.startSeconds ?? download.positionTicks / TICKS_PER_SECOND;
  const loadId = crypto.randomUUID();
  const title = downloadTitle(download.meta);
  const webm = extensionOf(download.videoFile) === "webm";

  return {
    media: {
      loadId,
      itemId: download.itemId,
      title,
      poster: null,
      backdrop: null,
      runtimeSeconds: download.meta.runtimeTicks / TICKS_PER_SECOND,
      // The file has the one track the device plays; there is no other to choose.
      audio: [],
      audioIndex: download.meta.audioIndex,
      subtitles: download.subtitles
        .filter((s) => s.file)
        .map(({ index, label }) => ({ index, label })),
      subtitleIndex,
      subtitleOffsets,
      segments: download.meta.segments,
      mediaSourceId: download.mediaSourceId,
      playSessionId: null,
      method: hls ? "Transcode" : "DirectPlay",
      downloadId: download.id,
      posterSrc: posterUrl(download.id),
      played: download.played,
    },
    request: {
      loadId,
      itemId: download.itemId,
      mediaSourceId: download.mediaSourceId,
      playSessionId: null,
      path: `/${download.videoFile}`,
      hls,
      container: hls ? null : webm ? "webm" : "mp4",
      title,
      startSeconds,
      // As when casting from the server: only the one in use, in several time shifts.
      subtitles: subtitle
        ? subtitleOffsets.map((offset) => ({
            id: variantId(subtitle.index, offset),
            path: shiftedPath(`/${subtitle.file}`, offset),
            name: subtitle.label,
            language: subtitle.language,
          }))
        : [],
      activeSubtitle: subtitle ? variantId(subtitle.index, savedOffset) : null,
      textStyle: textTrackStyle(resolveStyle(style)),
      downloadId: download.id,
    },
  };
}
