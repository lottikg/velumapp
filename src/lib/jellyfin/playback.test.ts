import { describe, expect, it } from "vitest";
import { buildDeviceProfile } from "./deviceProfile";
import { choosePlayback } from "./playback";

describe("device profile", () => {
  it("only advertises what the webview reports", () => {
    const profile = buildDeviceProfile((mime) => mime.includes("avc1") || mime.includes("mp4a"));
    const containers = profile.DirectPlayProfiles!.map((p) => p.Container);
    expect(containers).toContain("mkv");
    expect(profile.DirectPlayProfiles![0]).toMatchObject({ VideoCodec: "h264", AudioCodec: "aac" });
  });

  it("leaves Matroska out when unsupported", () => {
    const profile = buildDeviceProfile((mime) => !mime.includes("matroska"));
    expect(profile.DirectPlayProfiles!.map((p) => p.Container)).not.toContain("mkv");
  });
});

describe("play method", () => {
  it("prefers direct play", () => {
    const playback = choosePlayback("i1", { Id: "s1", SupportsDirectPlay: true }, "p1");
    expect(playback).toMatchObject({
      method: "DirectPlay",
      path: "/Videos/i1/stream?static=true&mediaSourceId=s1",
      hls: false,
    });
  });

  it("tells a remux apart from a video transcode", () => {
    const source = (reason: string) => ({
      SupportsDirectPlay: false,
      TranscodingUrl: `/videos/i1/master.m3u8?TranscodeReasons=${reason}`,
    });
    expect(choosePlayback("i1", source("ContainerNotSupported"), null)?.method).toBe("DirectStream");
    expect(choosePlayback("i1", source("VideoCodecNotSupported"), null)?.method).toBe("Transcode");
  });

  it("keeps external text subtitles", () => {
    const playback = choosePlayback(
      "i1",
      {
        SupportsDirectPlay: true,
        MediaStreams: [
          { Type: "Subtitle", Index: 2, DeliveryMethod: "External", DeliveryUrl: "/Videos/x.vtt" },
          { Type: "Subtitle", Index: 3, DeliveryMethod: "Encode" },
        ],
      },
      null,
    );
    expect(playback?.subtitles.map((s) => s.index)).toEqual([2]);
  });

  it("reports sources that cannot be played", () => {
    expect(choosePlayback("i1", { SupportsDirectPlay: false }, null)).toBeNull();
  });
});
