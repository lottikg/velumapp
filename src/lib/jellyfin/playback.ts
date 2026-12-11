import { invoke } from "@tauri-apps/api/core";
import type { MediaStream } from "@jellyfin/sdk/lib/generated-client/models/media-stream";
import type { MediaSourceInfo } from "@jellyfin/sdk/lib/generated-client/models/media-source-info";
import { getMediaInfoApi } from "@jellyfin/sdk/lib/utils/api/media-info-api";
import type { DeviceProfile } from "@jellyfin/sdk/lib/generated-client/models/device-profile";
import { buildDeviceProfile, webviewCanPlay } from "./deviceProfile";
import type { Context } from "./items";

export type PlayMethod = "DirectPlay" | "DirectStream" | "Transcode";

export interface Subtitle {
  index: number;
  label: string;
  language: string;
  /** Server path of the WebVTT file. */
  path: string;
}

export interface Playback {
  method: PlayMethod;
  /** Server path, to be appended to the proxy base URL. */
  path: string;
  hls: boolean;
  playSessionId: string | null;
  subtitles: Subtitle[];
  source: MediaSourceInfo;
  reasons: string[];
  /** Stream index of the audio track being heard. */
  audioIndex: number | null;
}

export interface AudioTrack {
  index: number;
  label: string;
}

const audioStreams = (source: MediaSourceInfo) =>
  (source.MediaStreams ?? []).filter((s) => s.Type === "Audio");

export const audioTracks = (source: MediaSourceInfo): AudioTrack[] =>
  audioStreams(source).map((s) => ({
    index: s.Index ?? 0,
    label: s.DisplayTitle ?? s.Language ?? String(s.Index),
  }));

/**
 * The track the webview plays when given the original file, which it cannot be
 * told to change. `null` when that is not predictable: the file flags another
 * track than the first as default.
 */
export function nativeAudioIndex(source: MediaSourceInfo): number | null {
  const [first, ...others] = audioStreams(source);
  if (!first || others.some((s) => s.IsDefault)) return null;
  return first.Index ?? null;
}

const subtitleOf = (stream: MediaStream): Subtitle | null =>
  stream.Type === "Subtitle" && stream.DeliveryUrl && stream.DeliveryMethod === "External"
    ? {
        index: stream.Index ?? 0,
        label: stream.DisplayTitle ?? stream.Language ?? String(stream.Index),
        language: stream.Language ?? "und",
        path: stream.DeliveryUrl,
      }
    : null;

/** Chooses how to play a source: direct whenever the server allows it. */
export function choosePlayback(
  itemId: string,
  source: MediaSourceInfo,
  playSessionId: string | null,
): Playback | null {
  const subtitles = (source.MediaStreams ?? []).flatMap((s) => subtitleOf(s) ?? []);
  const common = {
    source,
    playSessionId,
    subtitles,
    audioIndex: source.DefaultAudioStreamIndex ?? audioTracks(source)[0]?.index ?? null,
  };

  if (source.SupportsDirectPlay) {
    const query = new URLSearchParams({ static: "true", mediaSourceId: source.Id ?? itemId });
    if (source.ETag) query.set("tag", source.ETag);
    return {
      ...common,
      method: "DirectPlay",
      path: `/Videos/${itemId}/stream?${query}`,
      hls: false,
      reasons: [],
    };
  }

  const url = source.TranscodingUrl;
  if (!url) return null;
  const params = new URLSearchParams(url.slice(url.indexOf("?") + 1));
  const reasons = params.get("TranscodeReasons")?.split(",") ?? [];
  // The server copies the video when only the container or audio must change.
  const copiesVideo = reasons.every((r) => r.startsWith("Container") || r.startsWith("Audio"));
  return {
    ...common,
    method: copiesVideo ? "DirectStream" : "Transcode",
    path: url,
    hls: source.TranscodingSubProtocol === "hls" || url.includes(".m3u8"),
    reasons,
  };
}

/**
 * Asks for the video to be made again and not copied from the file: a copied one reaches the
 * Chromecast with the audio about a second out of sync (see docs/ARCHITECTURE.md).
 */
export const remakingVideo = (path: string) =>
  `${path}${path.includes("?") ? "&" : "?"}AllowVideoStreamCopy=false`;

interface PlaybackOptions {
  startTicks: number;
  directPlay: boolean;
  /** Absent to follow the server's choice, which honors the user's language. */
  audioIndex?: number;
  /** The player that will receive the stream; the webview by default. */
  profile?: DeviceProfile;
}

async function askServer(
  { api, userId }: Context,
  itemId: string,
  { startTicks, directPlay, audioIndex, profile: target }: PlaybackOptions,
  mediaSourceId?: string,
): Promise<Playback> {
  const profile = target ?? buildDeviceProfile(webviewCanPlay);
  const { data } = await getMediaInfoApi(api).getPostedPlaybackInfo({
    itemId,
    playbackInfoDto: {
      UserId: userId,
      StartTimeTicks: startTicks,
      DeviceProfile: profile,
      MaxStreamingBitrate: profile.MaxStreamingBitrate,
      EnableDirectPlay: directPlay,
      EnableDirectStream: true,
      EnableTranscoding: true,
      // The server only applies a track choice to the source it names.
      MediaSourceId: mediaSourceId,
      AudioStreamIndex: audioIndex,
    },
  });
  const source = data.MediaSources?.[0];
  const playback = source && choosePlayback(itemId, source, data.PlaySessionId ?? null);
  if (!playback) throw { kind: "unplayable", message: data.ErrorCode ?? "" };
  return playback;
}

/**
 * Direct play when it yields the wanted audio track; otherwise a stream where
 * the server puts that track (usually copying the video untouched).
 */
export async function requestPlayback(
  context: Context,
  itemId: string,
  options: PlaybackOptions,
): Promise<Playback> {
  const first = await askServer(context, itemId, { ...options, audioIndex: undefined });
  const wanted = options.audioIndex ?? first.audioIndex;
  if (wanted === null) return first;

  const heard =
    first.method === "DirectPlay" ? nativeAudioIndex(first.source) : first.audioIndex;
  // A single track is always the one heard.
  if (wanted === heard || audioTracks(first.source).length < 2) {
    return { ...first, audioIndex: wanted };
  }

  const converted = await askServer(
    context,
    itemId,
    { ...options, directPlay: false, audioIndex: wanted },
    first.source.Id ?? itemId,
  );
  return { ...converted, audioIndex: wanted };
}

export interface StreamSession {
  sessionId: string;
  baseUrl: string;
}

/** Opens the local proxy that adds the token to media requests. */
export const openStream = (serverId: string, userId: string) =>
  invoke<StreamSession>("open_stream", { serverId, userId });

export const closeStream = (sessionId: string, playSessionId: string | null) =>
  invoke<void>("close_stream", { sessionId, playSessionId });
