/** Asks the server how to play a track: the original file whenever possible. */
import type { DeviceProfile } from "@jellyfin/sdk/lib/generated-client/models/device-profile";
import { getMediaInfoApi } from "@jellyfin/sdk/lib/utils/api/media-info-api";
import { webviewCanPlay, type CanPlay } from "@/lib/jellyfin/deviceProfile";
import type { Context } from "@/lib/jellyfin/items";

const PROBES: { container: string; mime: string }[] = [
  { container: "mp3", mime: "audio/mpeg" },
  { container: "flac", mime: "audio/flac" },
  { container: "m4a,m4b,mp4", mime: 'audio/mp4; codecs="mp4a.40.2"' },
  { container: "aac", mime: "audio/aac" },
  { container: "ogg,oga", mime: 'audio/ogg; codecs="vorbis"' },
  { container: "opus,webm", mime: 'audio/webm; codecs="opus"' },
  { container: "wav", mime: "audio/wav" },
];

export function audioProfile(canPlay: CanPlay): DeviceProfile {
  return {
    Name: "Velum (music)",
    // High enough for any lossless file.
    MaxStreamingBitrate: 120_000_000,
    MaxStaticBitrate: 120_000_000,
    DirectPlayProfiles: PROBES.filter((p) => canPlay(p.mime)).map((p) => ({
      Type: "Audio",
      Container: p.container,
    })),
    // HLS, so converted tracks can still be sought.
    TranscodingProfiles: [
      {
        Type: "Audio",
        Container: "ts",
        Protocol: "hls",
        AudioCodec: "aac",
        Context: "Streaming",
        MaxAudioChannels: "2",
      },
    ],
  };
}

export interface TrackPlayback {
  /** Server path, to be appended to the proxy base URL. */
  path: string;
  hls: boolean;
  playSessionId: string | null;
  mediaSourceId: string;
  /** Of the original file, when it is played as it is. */
  container: string | null;
}

export async function requestTrack(
  { api, userId }: Context,
  itemId: string,
  profile: DeviceProfile = audioProfile(webviewCanPlay),
  /** Ask the server to convert the song, even if the file could be played as it is. */
  forceTranscode = false,
): Promise<TrackPlayback> {
  const { data } = await getMediaInfoApi(api).getPostedPlaybackInfo({
    itemId,
    playbackInfoDto: {
      UserId: userId,
      DeviceProfile: profile,
      MaxStreamingBitrate: profile.MaxStreamingBitrate,
      EnableDirectPlay: !forceTranscode,
      EnableDirectStream: !forceTranscode,
      EnableTranscoding: true,
    },
  });
  const source = data.MediaSources?.[0];
  const playSessionId = data.PlaySessionId ?? null;
  if (source?.SupportsDirectPlay && !forceTranscode) {
    const query = new URLSearchParams({ static: "true", mediaSourceId: source.Id ?? itemId });
    if (source.ETag) query.set("tag", source.ETag);
    return {
      path: `/Audio/${itemId}/stream?${query}`,
      hls: false,
      playSessionId,
      mediaSourceId: source.Id ?? itemId,
      container: source.Container ?? null,
    };
  }
  const url = source?.TranscodingUrl;
  if (!url) throw { kind: "unplayable", message: data.ErrorCode ?? "" };
  return {
    path: url,
    hls: source.TranscodingSubProtocol === "hls" || url.includes(".m3u8"),
    playSessionId,
    mediaSourceId: source.Id ?? itemId,
    container: null,
  };
}
