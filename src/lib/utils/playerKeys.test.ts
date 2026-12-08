import { describe, expect, it } from "vitest";
import { actionFor, nextOf } from "./playerKeys";

const key = (key: string, extra = {}) =>
  actionFor({ key, ctrlKey: false, metaKey: false, altKey: false, repeat: false, ...extra });

describe("player shortcuts", () => {
  it("maps the documented keys, in either case", () => {
    expect(key(" ")).toBe("togglePlay");
    expect(key("F")).toBe("toggleFullscreen");
    expect(key("ArrowLeft")).toBe("seekBack");
    expect(key("a")).toBe("nextAudio");
  });

  it("leaves system shortcuts alone", () => {
    expect(key("f", { ctrlKey: true })).toBeNull();
  });

  it("only repeats seeking and volume", () => {
    expect(key("ArrowUp", { repeat: true })).toBe("volumeUp");
    expect(key(" ", { repeat: true })).toBeNull();
  });

  it("cycles through options", () => {
    expect(nextOf([null, 1, 2], 2)).toBeNull();
    expect(nextOf([null, 1, 2], null)).toBe(1);
  });
});
