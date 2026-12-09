import { describe, expect, it } from "vitest";
import { compareSongs } from "@/lib/downloads/format";
import type { Download, TrackMeta } from "@/lib/downloads/types";
import { localTrack } from "./download";

const meta = (name: string, track: number | null, disc: number | null = null): TrackMeta => ({
  name,
  artist: "Artist",
  album: "Album",
  albumId: "al",
  image: null,
  duration: 200,
  format: null,
  track,
  disc,
});

const song = (id: string, m: TrackMeta, album = "Album"): Download =>
  ({
    id,
    itemId: `item-${id}`,
    videoFile: "audio.flac",
    meta: m,
    music: { artist: "Artist", album, coverItemId: null },
  }) as unknown as Download;

describe("downloaded songs", () => {
  it("play from their folder under the id of the song", () => {
    const track = localTrack(song("d1", meta("One", 1)));
    expect(track).toMatchObject({
      id: "item-d1",
      name: "One",
      albumId: "al",
      local: { downloadId: "d1", file: "audio.flac" },
    });
  });

  it("are ordered by album, disc and number", () => {
    const list = [
      song("c", meta("C", 1, 2)),
      song("b", meta("B", 2, 1)),
      song("a", meta("A", 1, 1)),
      song("z", meta("Z", 1, 1), "Zebra"),
    ];
    expect(list.sort(compareSongs).map((d) => d.id)).toEqual(["a", "b", "c", "z"]);
  });
});
