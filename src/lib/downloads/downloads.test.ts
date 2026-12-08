import { describe, expect, it } from "vitest";
import { compareDownloads, downloadTitle, formatBytes, progressOf } from "./format";
import { byLanguage, folderTitle } from "./plan";
import type { Download, DownloadMeta } from "./types";

const download = (patch: Partial<Download>) =>
  ({ status: "downloading", kind: "original", bytesDone: 0, ...patch }) as Download;

describe("downloads", () => {
  it("measures progress by bytes or by segments", () => {
    expect(progressOf(download({ bytesDone: 25, bytesTotal: 100 }))).toBe(0.25);
    expect(progressOf(download({ bytesTotal: null }))).toBeNull();
    expect(progressOf(download({ kind: "converted", partsDone: 3, partsTotal: 4 }))).toBe(0.75);
    expect(progressOf(download({ status: "completed" }))).toBe(1);
  });

  it("formats sizes", () => {
    expect(formatBytes(4_200_000_000, "en")).toBe("4.2 GB");
    expect(formatBytes(512, "en")).toBe("512 byte");
  });

  it("names episodes and movies", () => {
    expect(
      folderTitle({ Type: "Episode", SeriesName: "Dark", ParentIndexNumber: 1, IndexNumber: 2, Name: "Lies" }),
    ).toBe("Dark S01E02 Lies");
    expect(folderTitle({ Type: "Movie", Name: "Duna", ProductionYear: 2021 })).toBe("Duna (2021)");
    expect(downloadTitle({ name: "Duna", year: 2021 } as DownloadMeta)).toBe("Duna (2021)");
  });

  it("keeps each series together, in episode order", () => {
    const episode = (seriesName: string, season: number, number: number) =>
      ({ name: "x", seriesName, season, episode: number }) as DownloadMeta;
    const sorted = [episode("B", 1, 1), episode("A", 2, 1), { name: "Filme" } as DownloadMeta, episode("A", 1, 2)]
      .sort(compareDownloads)
      .map((m) => `${m.seriesName ?? m.name}${m.season ?? ""}${m.episode ?? ""}`);
    expect(sorted).toEqual(["Filme", "A12", "A21", "B11"]);
  });

  it("matches the audio language in each episode", () => {
    const source = {
      MediaStreams: [
        { Type: "Audio" as const, Language: "por", Index: 1 },
        { Type: "Audio" as const, Language: "eng", Index: 2 },
      ],
    };
    expect(byLanguage("eng")(source)).toBe(2);
    expect(byLanguage("jpn")(source)).toBeUndefined();
    expect(byLanguage(undefined)(source)).toBeUndefined();
  });
});
