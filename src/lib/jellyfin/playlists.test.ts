import { describe, expect, it } from "vitest";
import { newTracks } from "./playlists";

describe("newTracks", () => {
  it("leaves out what the playlist already has", () => {
    expect(newTracks(["a", "b", "c"], ["b"])).toEqual(["a", "c"]);
  });

  it("adds each song once, in order", () => {
    expect(newTracks(["a", "b", "a"], [])).toEqual(["a", "b"]);
  });

  it("adds nothing when everything is there", () => {
    expect(newTracks(["a"], new Set(["a", "z"]))).toEqual([]);
  });
});
