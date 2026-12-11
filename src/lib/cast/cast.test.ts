import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SUBTITLE_STYLE } from "@/lib/utils/subtitleStyle";
import { invoke } from "@tauri-apps/api/core";
import { isLoaded, stepOffset, variantId, variantOffsets } from "./subtitleSync";
import { textTrackStyle } from "./textStyle";
import { shiftedPath } from "./prepare";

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

  it("declares a few time shifts around the saved one, within the limit", () => {
    expect(variantOffsets(0)).toEqual([-1, -0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8, 1]);
    expect(variantOffsets(2.4)[0]).toBe(1.4);
    expect(variantOffsets(2.4)).toHaveLength(11);
    // Near the limit there are fewer: nothing beyond ten seconds.
    const edge = variantOffsets(10);
    expect(edge.at(-1)).toBe(10);
    expect(edge).toHaveLength(6);
    expect(variantOffsets(-10)[0]).toBe(-10);
  });

  it("gives each subtitle and time shift its own track number", () => {
    const ids = [0, 1, 35].flatMap((index) =>
      variantOffsets(0).map((offset) => variantId(index, offset)),
    );
    expect(new Set(ids).size).toBe(ids.length);
    // The sender and the device agree on a shift without a table.
    expect(variantId(0, 0)).toBe(1500);
    expect(variantId(0, 0.2)).toBe(variantId(0, 0.2 + 1e-9));
    expect(variantId(0, -10)).toBe(1450);
    expect(variantId(0, 10)).toBe(1550);
  });

  it("recognizes the shifts the device already has", () => {
    const loaded = variantOffsets(1);
    expect(isLoaded(loaded, 1.6)).toBe(true);
    expect(isLoaded(loaded, 0.4)).toBe(true);
    expect(isLoaded(loaded, 0)).toBe(true);
    expect(isLoaded(loaded, 2)).toBe(true);
    expect(isLoaded(loaded, -0.2)).toBe(false);
    expect(isLoaded(loaded, 2.2)).toBe(false);
  });

  it("changes the active track instead of loading again when the shift is on the device", () => {
    useCastStore.setState({
      media: { loadId: "a", subtitleIndex: 2, subtitleOffsets: variantOffsets(0) } as never,
    });
    expect(useCastStore.getState().setSubtitleOffset(0.4)).toBe(true);
    expect(invoke).toHaveBeenLastCalledWith("cast_command", {
      command: { type: "subtitle", id: variantId(2, 0.4) },
    });
    // Past the window the video has to load again, and nothing is sent.
    vi.mocked(invoke).mockClear();
    expect(useCastStore.getState().setSubtitleOffset(3)).toBe(false);
    expect(invoke).not.toHaveBeenCalled();
    // Without a subtitle there is nothing to move.
    useCastStore.setState({ media: { loadId: "a", subtitleIndex: null, subtitleOffsets: [] } as never });
    expect(useCastStore.getState().setSubtitleOffset(0)).toBe(false);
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
