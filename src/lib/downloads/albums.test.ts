import { describe, expect, it } from "vitest";
import { groupAlbums } from "./albums";
import type { Download } from "./types";

const song = (id: string, artist: string, album: string, bytes: number) =>
  ({ id, bytesDone: bytes, music: { artist, album, coverItemId: null } }) as unknown as Download;

describe("groupAlbums", () => {
  it("groups songs by artist and album, summing their size, keeping the order", () => {
    const groups = groupAlbums([
      song("a", "X", "One", 10),
      song("b", "X", "One", 5),
      song("c", "X", "Two", 7),
      song("d", "Y", "One", 3),
    ]);
    expect(groups.map((g) => [g.artist, g.album, g.songs.map((s) => s.id), g.bytes])).toEqual([
      ["X", "One", ["a", "b"], 15],
      ["X", "Two", ["c"], 7],
      ["Y", "One", ["d"], 3],
    ]);
  });
});
