import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SUBTITLE_STYLE } from "@/lib/utils/subtitleStyle";
import { stepOffset } from "./subtitleSync";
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

  it("steps subtitle timing by 0.2 s, passing through zero", () => {
    let value = 0;
    for (let i = 0; i < 3; i++) value = stepOffset(value, -1);
    expect(value).toBe(-0.6);
    for (let i = 0; i < 3; i++) value = stepOffset(value, 1);
    expect(value).toBe(0);
    // A value saved with the previous step joins the new one.
    expect([stepOffset(-0.5, -1), stepOffset(-0.5, 1)]).toEqual([-0.6, -0.4]);
    expect(stepOffset(10, 1)).toBe(10);
  });

  it("ignores updates about a replaced video", () => {
    useCastStore.setState({ media: { loadId: "new" } as never });
    useCastStore.getState().setStatus({ loadId: "old" } as never);
    expect(useCastStore.getState().status).toBeNull();
    useCastStore.getState().setStatus({ loadId: "new" } as never);
    expect(useCastStore.getState().status).not.toBeNull();
  });
});
