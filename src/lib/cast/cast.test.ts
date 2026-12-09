import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SUBTITLE_STYLE } from "@/lib/utils/subtitleStyle";
import { textTrackStyle } from "./textStyle";
import { shiftedPath, trackId } from "./prepare";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(async () => {}), convertFileSrc: String }));

const { useCastStore } = await import("@/lib/store/castStore");

describe("casting", () => {
  beforeEach(() => {
    useCastStore.setState({ media: null, status: null });
  });

  it("translates the subtitle appearance", () => {
    expect(textTrackStyle({ ...DEFAULT_SUBTITLE_STYLE, size: "huge", color: "yellow" })).toMatchObject({
      fontScale: 1.6,
      foregroundColor: "#FFE34DFF",
      backgroundColor: "#00000000",
      edgeType: "OUTLINE",
    });
  });

  it("numbers subtitle tracks from one", () => {
    expect(trackId(0)).toBe(1);
    expect(trackId(null)).toBeNull();
  });

  it("asks the relay to move subtitles only when adjusted", () => {
    expect(shiftedPath("/Videos/a/Stream.vtt", 0)).toBe("/Videos/a/Stream.vtt");
    expect(shiftedPath("/Videos/a/Stream.vtt", -2)).toBe("/Videos/a/Stream.vtt?velumShiftMs=-2000");
    expect(shiftedPath("/s.vtt?x=1", 0.5)).toBe("/s.vtt?x=1&velumShiftMs=500");
  });

  it("ignores updates about a replaced video", () => {
    useCastStore.setState({ media: { loadId: "new" } as never });
    useCastStore.getState().setStatus({ loadId: "old" } as never);
    expect(useCastStore.getState().status).toBeNull();
    useCastStore.getState().setStatus({ loadId: "new" } as never);
    expect(useCastStore.getState().status).not.toBeNull();
  });
});
