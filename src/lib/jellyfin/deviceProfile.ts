import type { DeviceProfile } from "@jellyfin/sdk/lib/generated-client/models/device-profile";

/** Whether the webview can play a MIME type with codecs. */
export type CanPlay = (mime: string) => boolean;

export const webviewCanPlay: CanPlay = (mime) => {
  if (document.createElement("video").canPlayType(mime) !== "") return true;
  return typeof MediaSource !== "undefined" && MediaSource.isTypeSupported(mime);
};

const VIDEO_PROBES = {
  h264: 'video/mp4; codecs="avc1.640029"',
  hevc: 'video/mp4; codecs="hvc1.1.6.L120.90"',
  vp9: 'video/mp4; codecs="vp09.00.40.08"',
  av1: 'video/mp4; codecs="av01.0.08M.08"',
};

const AUDIO_PROBES = {
  aac: 'audio/mp4; codecs="mp4a.40.2"',
  mp3: "audio/mpeg",
  opus: 'audio/mp4; codecs="opus"',
  flac: 'audio/mp4; codecs="flac"',
  ac3: 'audio/mp4; codecs="ac-3"',
  eac3: 'audio/mp4; codecs="ec-3"',
};

const MAX_BITRATE = 120_000_000;
/** Their Wi-Fi cannot keep up with much more. */
const CAST_BITRATE = 20_000_000;

const supported = (probes: Record<string, string>, canPlay: CanPlay) =>
  Object.entries(probes)
    .filter(([, mime]) => canPlay(mime))
    .map(([codec]) => codec);

/** Tells the server what can be played directly and what to transcode into. */
export function buildDeviceProfile(canPlay: CanPlay): DeviceProfile {
  const video = supported(VIDEO_PROBES, canPlay).join(",");
  const audio = supported(AUDIO_PROBES, canPlay).join(",");
  const containers = ["mp4,m4v"];
  // Only some webviews open Matroska files; the rest get them remuxed.
  if (canPlay('video/x-matroska; codecs="avc1.640029"')) containers.push("mkv");

  return {
    Name: "Velum",
    MaxStreamingBitrate: MAX_BITRATE,
    MaxStaticBitrate: MAX_BITRATE,
    DirectPlayProfiles: [
      ...containers.map((Container) => ({
        Type: "Video" as const,
        Container,
        VideoCodec: video,
        AudioCodec: audio,
      })),
      { Type: "Video" as const, Container: "webm", VideoCodec: "vp8,vp9,av1", AudioCodec: "opus,vorbis" },
    ],
    TranscodingProfiles: [
      {
        Type: "Video",
        Container: "ts",
        Protocol: "hls",
        VideoCodec: "h264",
        AudioCodec: "aac,mp3",
        Context: "Streaming",
        MaxAudioChannels: "2",
        MinSegments: 1,
        BreakOnNonKeyFrames: true,
      },
    ],
    CodecProfiles: [
      {
        // 10-bit H.264 is not decoded by browsers.
        Type: "Video",
        Codec: "h264",
        Conditions: [
          { Condition: "LessThanEqual", Property: "VideoBitDepth", Value: "8", IsRequired: false },
        ],
      },
    ],
    // The server converts SRT to WebVTT, the only format `<track>` reads.
    SubtitleProfiles: [{ Format: "vtt", Method: "External" }],
  };
}

/**
 * What the oldest Chromecasts still in use (1st and 2nd generation) decode:
 * H.264 up to 1080p (level 4.1) and VP8. Everything else is converted.
 */
export function chromecastProfile(): DeviceProfile {
  return {
    Name: "Velum (Chromecast)",
    MaxStreamingBitrate: CAST_BITRATE,
    MaxStaticBitrate: CAST_BITRATE,
    DirectPlayProfiles: [
      { Type: "Video", Container: "mp4,m4v", VideoCodec: "h264", AudioCodec: "aac,mp3" },
      { Type: "Video", Container: "webm", VideoCodec: "vp8", AudioCodec: "vorbis,opus" },
    ],
    TranscodingProfiles: [
      {
        Type: "Video",
        Container: "ts",
        Protocol: "hls",
        VideoCodec: "h264",
        AudioCodec: "aac",
        Context: "Streaming",
        MaxAudioChannels: "2",
        MinSegments: 1,
        // Experiment: segments cut off keyframes may leave the audio out of sync after a seek.
        BreakOnNonKeyFrames: false,
      },
    ],
    CodecProfiles: [
      {
        Type: "Video",
        Codec: "h264",
        Conditions: [
          { Condition: "LessThanEqual", Property: "VideoBitDepth", Value: "8", IsRequired: false },
          { Condition: "LessThanEqual", Property: "VideoLevel", Value: "41", IsRequired: false },
          { Condition: "LessThanEqual", Property: "Width", Value: "1920", IsRequired: false },
        ],
      },
    ],
    SubtitleProfiles: [{ Format: "vtt", Method: "External" }],
  };
}
