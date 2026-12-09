import { beforeEach, describe, expect, it, vi } from "vitest";
import { audioFormat } from "./format";
import { audioProfile } from "./playback";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: String }));

const { useMusicStore } = await import("@/lib/store/musicStore");

const item = (Codec: string, extra: object) => ({
  MediaSources: [{ MediaStreams: [{ Type: "Audio" as const, Codec, ...extra }] }],
});

describe("music", () => {
  beforeEach(() => useMusicStore.getState().stop());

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
});
