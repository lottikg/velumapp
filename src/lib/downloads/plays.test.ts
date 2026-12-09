import { describe, expect, it } from "vitest";
import { playsUpdate } from "./sync";

describe("playsUpdate", () => {
  it("adds the plays heard offline to the server's count", () => {
    const update = playsUpdate(
      { PlayCount: 4, LastPlayedDate: "2026-01-01T00:00:00.000Z" },
      2,
      Date.parse("2026-02-01T10:00:00Z"),
    );
    expect(update).toEqual({
      PlayCount: 6,
      Played: true,
      LastPlayedDate: "2026-02-01T10:00:00.000Z",
    });
  });

  it("never moves the last play back in time", () => {
    const update = playsUpdate(
      { PlayCount: 1, LastPlayedDate: "2026-03-01T00:00:00.000Z" },
      1,
      Date.parse("2026-02-01T00:00:00Z"),
    );
    expect(update.LastPlayedDate).toBe("2026-03-01T00:00:00.000Z");
  });

  it("starts from zero when the server has no count", () => {
    expect(playsUpdate({}, 1, 1000).PlayCount).toBe(1);
  });
});
