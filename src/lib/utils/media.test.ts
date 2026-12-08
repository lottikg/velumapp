import { describe, expect, it } from "vitest";
import { formatDuration, qualityBadges, subtitleOf } from "./media";

const video = (Width: number, Height: number, extra = {}) => ({
  MediaStreams: [{ Type: "Video" as const, Width, Height, ...extra }],
});

describe("media helpers", () => {
  it("labels resolution and dynamic range", () => {
    // Cinemascope 4K is much shorter than 2160 lines.
    expect(qualityBadges(video(3840, 1600, { VideoRange: "HDR" }))).toEqual(["4K", "HDR"]);
    expect(qualityBadges(video(1920, 800))).toEqual(["1080p"]);
    expect(qualityBadges(video(3840, 2160, { VideoRangeType: "DOVIWithHDR10" }))).toEqual([
      "4K",
      "DV",
    ]);
    expect(qualityBadges(video(720, 480))).toEqual([]);
    expect(qualityBadges({})).toEqual([]);
  });

  it("formats durations", () => {
    expect(formatDuration(2_050_000_000)).toBe("3:25");
    expect(formatDuration(36_610_000_000)).toBe("1:01:01");
  });

  it("describes episodes by season and number", () => {
    expect(subtitleOf({ Type: "Episode", ParentIndexNumber: 2, IndexNumber: 5, Name: "Pilot" })).toBe(
      "S2:E5 · Pilot",
    );
  });
});
