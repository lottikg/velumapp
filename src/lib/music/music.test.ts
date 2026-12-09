import { beforeEach, describe, expect, it, vi } from "vitest";
import { audioFormat } from "./format";
import { audioProfile } from "./playback";
import { entries, insertNext, restoreOrder, shuffleUpcoming } from "./queue";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: String }));

const { useMusicStore } = await import("@/lib/store/musicStore");
const { useUiStore } = await import("@/lib/store/uiStore");
const tracks = (...ids: string[]) => ids.map((id) => ({ id }) as never);
const ids = (queue: unknown[]) => queue.map((e) => (e as { id: string }).id).join("");

const item = (Codec: string, extra: object) => ({
  MediaSources: [{ MediaStreams: [{ Type: "Audio" as const, Codec, ...extra }] }],
});

describe("music", () => {
  beforeEach(() => {
    useMusicStore.getState().stop();
    useUiStore.setState({ musicShuffle: false, musicRepeat: "off" });
  });

  it("describes lossless by resolution and lossy by bitrate", () => {
    expect(audioFormat(item("flac", { BitDepth: 24, SampleRate: 96000 }))).toEqual({
      label: "FLAC",
      detail: "24-bit · 96 kHz",
      lossless: true,
    });
    expect(audioFormat(item("mp3", { BitRate: 320000, SampleRate: 44100 }))).toEqual({
      label: "MP3",
      detail: "320 kbps",
      lossless: false,
    });
    expect(audioFormat({})).toBeNull();
  });

  it("offers direct play only for what the webview plays", () => {
    const profile = audioProfile((mime) => mime === "audio/flac");
    expect(profile.DirectPlayProfiles).toEqual([{ Type: "Audio", Container: "flac" }]);
  });

  it("walks the queue and stops at its end", () => {
    const queue = ["a", "b"].map((id) => ({ id }) as never);
    const store = () => useMusicStore.getState();
    store().play(queue, 0);
    store().next();
    expect([store().index, store().playing]).toEqual([1, true]);
    store().next();
    expect([store().index, store().playing]).toEqual([1, false]);
  });

  it("restarts the track before going back to the previous one", () => {
    const store = () => useMusicStore.getState();
    store().play(["a", "b"].map((id) => ({ id }) as never), 1);
    useMusicStore.setState({ position: 30 });
    store().previous();
    expect([store().index, store().seekTo]).toEqual([1, 0]);
    store().previous();
    expect(store().index).toBe(0);
  });

  it("shuffles only what is still to come, and restores the order", () => {
    const queue = entries([{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }]);
    const mixed = shuffleUpcoming(queue, 1, () => 0);
    expect(ids(mixed)).toBe("abdc");
    expect(restoreOrder(mixed, 2)).toMatchObject({ index: 3 });
  });

  it("keeps 'play next' tracks in place after unshuffling", () => {
    const queue = entries([{ id: "a" }, { id: "b" }]);
    const added = insertNext(queue, 0, [{ id: "x" }, { id: "y" }]);
    expect(ids(added)).toBe("axyb");
    expect(ids(restoreOrder(added, 0).queue)).toBe("axyb");
  });

  it("starts with the chosen track when shuffling", () => {
    useUiStore.setState({ musicShuffle: true });
    const store = () => useMusicStore.getState();
    store().play(tracks("a", "b", "c"), 2);
    expect([store().index, ids(store().queue)[0], store().queue.length]).toEqual([0, "c", 3]);
  });

  it("repeats the queue or the track", () => {
    const store = () => useMusicStore.getState();
    store().play(tracks("a", "b"), 1);
    useUiStore.setState({ musicRepeat: "one" });
    store().ended();
    expect([store().index, store().playing]).toEqual([1, true]);
    useUiStore.setState({ musicRepeat: "all" });
    store().ended();
    expect([store().index, store().playing]).toEqual([0, true]);
  });

  it("keeps the right track current when entries are removed", () => {
    const store = () => useMusicStore.getState();
    store().play(tracks("a", "b", "c"), 1);
    store().remove(store().queue[0].key);
    expect([store().index, ids(store().queue)]).toEqual([0, "bc"]);
    store().remove(store().queue[0].key);
    expect([store().index, ids(store().queue), store().playing]).toEqual([0, "c", true]);
    store().remove(store().queue[0].key);
    expect(store().queue).toEqual([]);
  });
});
