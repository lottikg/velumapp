import { describe, expect, it } from "vitest";
import { segmentAt, segmentsFromChapters } from "./segments";

const chapter = (Name: string, seconds: number) => ({
  Name,
  StartPositionTicks: seconds * 10_000_000,
});
const detect = (chapters: ReturnType<typeof chapter>[]) =>
  segmentsFromChapters(chapters, 1200 * 10_000_000);

describe("intro and credits", () => {
  it("reads named chapters", () => {
    expect(
      detect([chapter("Cena 1", 0), chapter("Abertura", 60), chapter("Cena 2", 150), chapter("Créditos", 1100)]),
    ).toEqual([
      { kind: "intro", start: 60, end: 150 },
      { kind: "credits", start: 1100, end: 1200 },
    ]);
  });

  it("distrusts a long opening or early credits", () => {
    expect(detect([chapter("Opening", 0), chapter("Credits", 400), chapter("Fim", 600)])).toEqual([]);
  });

  it("ignores numbered chapters", () => {
    expect(detect([chapter("Chapter 1", 0), chapter("Chapter 2", 600)])).toEqual([]);
  });

  it("finds the current segment", () => {
    const segments = [{ kind: "intro" as const, start: 10, end: 20 }];
    expect(segmentAt(segments, 12)).toBe(segments[0]);
    expect(segmentAt(segments, 19.5)).toBeUndefined();
    expect(segmentAt(segments, 5)).toBeUndefined();
  });
});
