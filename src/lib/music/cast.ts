/** Playing a song on a Chromecast. */
import type { DeviceProfile } from "@jellyfin/sdk/lib/generated-client/models/device-profile";
import type { CastRequest } from "@/lib/cast/commands";
import type { Context } from "@/lib/jellyfin/items";
import type { ReportTarget } from "@/lib/jellyfin/progress";
import type { QueueTrack } from "@/lib/store/musicStore";
import { requestTrack } from "./playback";

/** Chromecasts play more than the webview, but not high-resolution audio. */
const MAX_SAMPLE_RATE = 96_000;
const MAX_BITRATE = 20_000_000;

export function castAudioProfile(): DeviceProfile {
  return {
    Name: "Velum (Chromecast music)",
    MaxStreamingBitrate: MAX_BITRATE,
    MaxStaticBitrate: MAX_BITRATE,
    DirectPlayProfiles: [
      { Type: "Audio", Container: "mp3" },
      { Type: "Audio", Container: "flac" },
      { Type: "Audio", Container: "m4a,m4b,mp4", AudioCodec: "aac" },
      { Type: "Audio", Container: "ogg,oga", AudioCodec: "vorbis,opus" },
      { Type: "Audio", Container: "opus" },
      { Type: "Audio", Container: "wav" },
    ],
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
    CodecProfiles: [
      {
        Type: "Audio",
        Conditions: [
          {
            Condition: "LessThanEqual",
            Property: "AudioSampleRate",
            Value: String(MAX_SAMPLE_RATE),
            IsRequired: false,
          },
        ],
      },
    ],
  };
}

const coverPath = (track: QueueTrack) =>
  track.image
    ? `/Items/${track.image.itemId}/Images/${track.image.type}?tag=${track.image.tag}&maxWidth=512&quality=90`
    : null;

export async function prepareMusicCast(
  context: Context,
  track: QueueTrack,
  startSeconds: number,
  /** After the device failed to read the file as it is. */
  forceTranscode = false,
): Promise<{ loadId: string; target: ReportTarget; request: CastRequest }> {
  const playback = await requestTrack(context, track.id, castAudioProfile(), forceTranscode);
  const loadId = crypto.randomUUID();
  return {
    loadId,
    target: {
      itemId: track.id,
      mediaSourceId: playback.mediaSourceId,
      playSessionId: playback.playSessionId,
      method: playback.hls ? "Transcode" : "DirectPlay",
    },
    request: {
      loadId,
      itemId: track.id,
      mediaSourceId: playback.mediaSourceId,
      playSessionId: playback.playSessionId,
      path: playback.path,
      hls: playback.hls,
      container: playback.container,
      title: track.name,
      startSeconds,
      music: { artist: track.artist, album: track.album, cover: coverPath(track) },
    },
  };
}
