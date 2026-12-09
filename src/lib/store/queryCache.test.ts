import { afterEach, describe, expect, it } from "vitest";
import { clearCache, markLibraryStale, readCache, useCacheVersion, writeCache } from "./queryCache";

afterEach(clearCache);

describe("markLibraryStale", () => {
  it("keeps what is cached but no longer fresh, and tells the screens", () => {
    writeCache("a|home|x", [1]);
    writeCache("a|pages|movies", { items: [], total: 0 });
    const before = useCacheVersion.getState();
    markLibraryStale();
    expect(readCache("a|home|x")).toEqual({ value: [1], stale: true });
    expect(readCache("a|pages|movies")?.stale).toBe(true);
    expect(useCacheVersion.getState()).toBe(before + 1);
  });
});
