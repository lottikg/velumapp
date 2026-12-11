import { describe, expect, it } from "vitest";
import { remakingVideo } from "@/lib/jellyfin/playback";
import { estimateSize, type Plan } from "./plan";

const plan = (path: string, method: string, size?: number): Plan =>
  ({
    item: { RunTimeTicks: 36_000_000_000 },
    playback: { path, method, source: { Size: size } },
    kind: "converted",
    forTv: false,
  }) as unknown as Plan;

describe("converted downloads", () => {
  it("asks the server to make the video again", () => {
    expect(remakingVideo("/videos/a/main.m3u8?x=1")).toBe(
      "/videos/a/main.m3u8?x=1&AllowVideoStreamCopy=false",
    );
    expect(remakingVideo("/videos/a/main.m3u8")).toBe(
      "/videos/a/main.m3u8?AllowVideoStreamCopy=false",
    );
  });

  it("estimates the size from the bitrates the server was told to use", () => {
    // One hour at 8 Mbps of video and 0.2 of audio, with 5% for the container.
    expect(
      estimateSize(plan("/v/main.m3u8?VideoBitrate=8000000&AudioBitrate=200000", "Transcode")),
    ).toBe(Math.round(((8_200_000 * 3600) / 8) * 1.05));
    expect(estimateSize(plan("/v/main.m3u8?a=1", "Transcode"))).toBeNull();
    // A copied video is about the size of the file.
    expect(estimateSize(plan("/v/main.m3u8", "DirectStream", 1_300_000_000))).toBe(1_300_000_000);
  });
});
