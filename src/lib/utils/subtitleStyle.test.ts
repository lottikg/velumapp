import { describe, expect, it } from "vitest";
import { DEFAULT_SUBTITLE_STYLE, positionCss, resolveStyle, textCss } from "./subtitleStyle";

describe("subtitle appearance", () => {
  it("keeps valid saved choices and replaces the rest", () => {
    expect(resolveStyle({ size: "huge", color: "pink" as never })).toEqual({
      ...DEFAULT_SUBTITLE_STYLE,
      size: "huge",
    });
    expect(resolveStyle(undefined)).toEqual(DEFAULT_SUBTITLE_STYLE);
  });

  it("scales text with the player", () => {
    expect(textCss(DEFAULT_SUBTITLE_STYLE).fontSize).toBe("calc(4.4 * 1cqh)");
  });

  it("lifts bottom subtitles above the controls", () => {
    expect(positionCss(DEFAULT_SUBTITLE_STYLE, false)).toEqual({ bottom: "5%" });
    expect(positionCss(DEFAULT_SUBTITLE_STYLE, true)).toEqual({ bottom: "max(5%, 6.5rem)" });
  });
});
