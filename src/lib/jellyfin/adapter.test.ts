import { beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { toAppError } from "@/lib/utils/errors";
import { fetchCurrentUser } from "./auth";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
const invokeMock = vi.mocked(invoke);

const reply = (status: number, body: string) => ({
  status,
  headers: { "content-type": "application/json" },
  body,
});

describe("SDK over the Tauri adapter", () => {
  // Braces matter: a function returned from a hook runs as its teardown.
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it("sends a relative path and parses the JSON reply", async () => {
    invokeMock.mockResolvedValue(reply(200, '{"Id":"u1","Name":"ana"}'));

    const user = await fetchCurrentUser("s1", "u1", "https://host/jellyfin");

    expect(user.Name).toBe("ana");
    expect(invokeMock).toHaveBeenCalledWith("jellyfin_request", {
      serverId: "s1",
      userId: "u1",
      request: expect.objectContaining({ method: "get", path: "/Users/Me" }),
    });
  });

  it("reports an expired token as unauthorized", async () => {
    invokeMock.mockResolvedValue(reply(401, ""));
    const error = await fetchCurrentUser("s1", "u1", "https://host").catch(toAppError);
    expect(error).toMatchObject({ kind: "unauthorized" });
  });

  it("keeps the kind of errors raised by Rust", async () => {
    invokeMock.mockRejectedValue({ kind: "timeout", message: "slow" });
    const error = await fetchCurrentUser("s1", "u1", "https://host").catch(toAppError);
    expect(error).toEqual({ kind: "timeout", message: "slow" });
  });
});
