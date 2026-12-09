import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchCurrentUser } from "@/lib/jellyfin/auth";
import * as commands from "@/lib/jellyfin/commands";
import type { ServersState } from "@/types";
import { useAuthStore } from "./authStore";
import { useUiStore } from "./uiStore";

vi.mock("@/lib/jellyfin/commands");
vi.mock("@/lib/jellyfin/auth");

const servers = (hasSession = true): ServersState => ({
  activeServerId: "s1",
  servers: [
    {
      id: "s1",
      name: "Home",
      url: "https://host",
      allowInvalidCerts: false,
      activeUserId: "u1",
      users: [{ id: "u1", name: "ana", hasSession }],
    },
  ],
});

const restore = async () => {
  await useAuthStore.getState().restore();
  return useAuthStore.getState();
};

describe("session restore", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(commands.getServers).mockResolvedValue(servers());
    vi.mocked(fetchCurrentUser).mockResolvedValue({ Name: "Ana" });
  });

  it("signs in automatically with a stored token", async () => {
    expect(await restore()).toMatchObject({ status: "signedIn", user: { id: "u1", name: "Ana" } });
  });

  it("asks for a server on first run", async () => {
    vi.mocked(commands.getServers).mockResolvedValue({ servers: [], activeServerId: null });
    expect(await restore()).toMatchObject({ status: "noServer" });
  });

  it("asks to sign in when there is no token", async () => {
    vi.mocked(commands.getServers).mockResolvedValue(servers(false));
    expect(await restore()).toMatchObject({ status: "signedOut", sessionExpired: false });
  });

  it("drops a token the server rejects", async () => {
    vi.mocked(fetchCurrentUser).mockRejectedValue({ response: { status: 401 } });
    expect(await restore()).toMatchObject({ status: "signedOut", sessionExpired: true });
    expect(commands.clearToken).toHaveBeenCalledWith("s1", "u1");
  });

  it("does not touch the server in offline mode", async () => {
    useUiStore.getState().setOfflineMode(true);
    try {
      expect(await restore()).toMatchObject({ status: "offline", user: null });
      expect(commands.probeServer).not.toHaveBeenCalled();
      expect(fetchCurrentUser).not.toHaveBeenCalled();
    } finally {
      useUiStore.getState().setOfflineMode(false);
    }
  });

  it("still asks to sign in in offline mode when there is no account", async () => {
    useUiStore.getState().setOfflineMode(true);
    vi.mocked(commands.getServers).mockResolvedValue(servers(false));
    try {
      expect(await restore()).toMatchObject({ status: "signedOut" });
    } finally {
      useUiStore.getState().setOfflineMode(false);
    }
  });

  it("goes offline and back online from the setting", async () => {
    await restore();
    await useAuthStore.getState().setOffline(true);
    expect(useAuthStore.getState().status).toBe("offline");
    await useAuthStore.getState().setOffline(false);
    expect(useAuthStore.getState().status).toBe("signedIn");
    expect(useUiStore.getState().offlineMode).toBe(false);
  });

  it("keeps the token when the server is unreachable", async () => {
    vi.mocked(commands.probeServer).mockRejectedValue({ kind: "network", message: "down" });
    expect(await restore()).toMatchObject({ status: "error", error: { kind: "network" } });
    expect(commands.clearToken).not.toHaveBeenCalled();
  });
});
