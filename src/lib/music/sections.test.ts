import { describe, expect, it } from "vitest";
import { arrange } from "./sections";

const t = (n: number, album: string, disc = 1) => ({ n, Album: album, ParentIndexNumber: disc });

describe("arrange", () => {
  it("leaves a plain album alone, with no headings", () => {
    const { items, headings } = arrange([t(1, "A"), t(2, "A")]);
    expect(items.map((x) => x.n)).toEqual([1, 2]);
    expect(headings).toEqual([null, null]);
  });

  it("separates what the server merged, by the album in each file", () => {
    // As the server sorts them: by number, so the two albums alternate.
    const mixed = [t(1, "Changes"), t(1, "Justice"), t(2, "Changes"), t(2, "Justice"), t(3, "Justice")];
    const { items, headings } = arrange(mixed);
    expect(items.map((x) => `${x.Album}${x.n}`)).toEqual([
      "Changes1",
      "Changes2",
      "Justice1",
      "Justice2",
      "Justice3",
    ]);
    expect(headings.map((h) => h?.album ?? null)).toEqual(["Changes", null, "Justice", null, null]);
  });

  it("marks the discs of an album that has several", () => {
    const { headings } = arrange([t(1, "A", 1), t(2, "A", 1), t(1, "A", 2)]);
    expect(headings).toEqual([{ album: null, disc: 1 }, null, { album: null, disc: 2 }]);
  });

  it("keeps the album and the disc together when both apply", () => {
    const { headings } = arrange([t(1, "A", 1), t(1, "A", 2), t(1, "B", 1)]);
    expect(headings).toEqual([
      { album: "A", disc: 1 },
      { album: "A", disc: 2 },
      { album: "B", disc: null },
    ]);
  });
});
