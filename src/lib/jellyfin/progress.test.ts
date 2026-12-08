import { beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { createApi } from "./client";
import { createReporter, type PlayerState } from "./progress";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

const sent: { path: string; body: Record<string, unknown> }[] = [];

const reporter = () =>
  createReporter(
    { api: createApi("s", "u", "https://host"), userId: "u" },
    { itemId: "i", mediaSourceId: "m", playSessionId: "p", method: "DirectPlay" },
  );

const at = (positionTicks: number): PlayerState => ({
  positionTicks,
  paused: false,
  muted: false,
  volume: 0.5,
  audioIndex: 1,
  subtitleIndex: null,
});

describe("progress reporting", () => {
  beforeEach(() => {
    sent.length = 0;
    vi.mocked(invoke).mockImplementation(async (_, args) => {
      const { path, body } = (args as { request: { path: string; body: string } }).request;
      sent.push({ path, body: JSON.parse(body) });
      return { status: 204, headers: {}, body: "" };
    });
  });

  it("stays silent if playback never started", async () => {
    await reporter().stop(at(0));
    expect(sent).toEqual([]);
  });

  it("sends start, progress and stop in order, once", async () => {
    const r = reporter();
    void r.update(at(10));
    void r.update(at(20.4));
    const stopped = r.stop(at(30));
    // Ignored: the session is already closed.
    void r.stop(at(40));
    void r.update(at(50));
    await stopped;

    expect(sent.map((s) => s.path)).toEqual([
      "/Sessions/Playing",
      "/Sessions/Playing/Progress",
      "/Sessions/Playing/Stopped",
    ]);
    expect(sent.map((s) => s.body.PositionTicks)).toEqual([10, 20, 30]);
    expect(sent[0].body).toMatchObject({ PlaySessionId: "p", VolumeLevel: 50 });
  });

  it("keeps reporting after a failure", async () => {
    const r = reporter();
    vi.mocked(invoke).mockRejectedValueOnce({ kind: "network", message: "down" });
    await r.update(at(1));
    await r.update(at(2));
    expect(sent.map((s) => s.path)).toEqual(["/Sessions/Playing/Progress"]);
  });
});
