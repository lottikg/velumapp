import { describe, expect, it } from "vitest";
import { watchedState } from "./progress";
import { reconcile } from "./sync";

const at = (iso: string) => Date.parse(iso);
const local = { positionTicks: 500, played: false, updatedAt: at("2026-05-02T00:00:00Z"), dirty: true };

describe("offline progress", () => {
  it("follows the server limits for resume and watched", () => {
    expect(watchedState(20, 1000, false)).toEqual({ positionTicks: 0, played: false });
    expect(watchedState(500, 1000, false)).toEqual({ positionTicks: 500, played: false });
    expect(watchedState(950, 1000, false)).toEqual({ positionTicks: 0, played: true });
    expect(watchedState(500, 1000, true)).toEqual({ positionTicks: 500, played: true });
  });

  it("sends offline progress that is newer", () => {
    expect(reconcile(local, { LastPlayedDate: "2026-05-01T00:00:00Z" })).toEqual({ action: "push" });
    expect(reconcile(local, {})).toEqual({ action: "push" });
  });

  it("keeps what was watched elsewhere afterwards", () => {
    const server = { LastPlayedDate: "2026-05-03T00:00:00Z", PlaybackPositionTicks: 900, Played: false };
    expect(reconcile(local, server)).toEqual({ action: "adopt", positionTicks: 900, played: false });
  });

  it("updates an unchanged copy from the server, and does nothing when equal", () => {
    const clean = { ...local, dirty: false };
    expect(reconcile(clean, { PlaybackPositionTicks: 0, Played: true })).toEqual({
      action: "adopt",
      positionTicks: 0,
      played: true,
    });
    expect(reconcile(clean, { PlaybackPositionTicks: 500, Played: false })).toBeNull();
    expect(reconcile(local, undefined)).toBeNull();
  });
});
