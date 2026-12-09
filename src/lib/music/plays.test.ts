import { describe, expect, it } from "vitest";
import { Listening, secondsNeeded } from "./plays";

describe("secondsNeeded", () => {
  it("is half of the song, up to four minutes", () => {
    expect(secondsNeeded(200)).toBe(100);
    expect(secondsNeeded(900)).toBe(240);
    expect(secondsNeeded(0)).toBe(30);
  });
});

describe("Listening", () => {
  const listen = (listening: Listening, from: number, to: number) => {
    let counted = false;
    for (let t = from; t <= to; t += 0.25) counted ||= listening.tick(t);
    return counted;
  };

  it("counts after listening to half, only once", () => {
    const listening = new Listening(100);
    expect(listen(listening, 0, 40)).toBe(false);
    expect(listen(listening, 40, 52)).toBe(true);
    expect(listen(listening, 52, 100)).toBe(false);
  });

  it("does not count a jump to the end", () => {
    const listening = new Listening(100);
    listening.tick(0);
    listening.tick(1);
    expect(listening.tick(95)).toBe(false);
    expect(listening.tick(96)).toBe(false);
  });
});
