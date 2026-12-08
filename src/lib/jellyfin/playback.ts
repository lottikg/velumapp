import { invoke } from "@tauri-apps/api/core";
import type { MediaStream } from "@jellyfin/sdk/lib/generated-client/models/media-stream";
import type { MediaSourceInfo } from "@jellyfin/sdk/lib/generated-client/models/media-source-info";
import { getMediaInfoApi } from "@jellyfin/sdk/lib/utils/api/media-info-api";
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
  const common = { source, playSessionId, subtitles };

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

export async function requestPlayback(
  { api, userId }: Context,
  itemId: string,
  startTicks: number,
  directPlay: boolean,
): Promise<Playback> {
  const profile = buildDeviceProfile(webviewCanPlay);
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
    },
  });
  const source = data.MediaSources?.[0];
  const playback = source && choosePlayback(itemId, source, data.PlaySessionId ?? null);
  if (!playback) throw { kind: "unplayable", message: data.ErrorCode ?? "" };
  return playback;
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
