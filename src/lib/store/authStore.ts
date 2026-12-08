import { create } from "zustand";
import { fetchCurrentUser } from "@/lib/jellyfin/auth";
import * as commands from "@/lib/jellyfin/commands";
import { toAppError, type AppError } from "@/lib/utils/errors";
import type { ServerInput } from "@/types";
import { clearCache } from "./queryCache";
import { selectActiveServer, useServerStore } from "./serverStore";

export type AuthStatus = "loading" | "noServer" | "signedOut" | "signedIn" | "error";

interface AuthState {
  status: AuthStatus;
  user: { id: string; name: string } | null;
  error: AppError | null;
  sessionExpired: boolean;
  /** Rebuilds the session of the active server and user (auto-login). */
  restore: () => Promise<void>;
  login: (serverId: string, username: string, password: string) => Promise<void>;
  logout: (serverId: string, userId: string, forget?: boolean) => Promise<void>;
  switchServer: (serverId: string) => Promise<void>;
  switchUser: (serverId: string, userId: string) => Promise<void>;
  saveServer: (input: ServerInput) => Promise<void>;
  removeServer: (serverId: string) => Promise<void>;
}

/** Only the most recent `restore` may write its result. */
let generation = 0;

export const useAuthStore = create<AuthState>()((set, get) => ({
  status: "loading",
  user: null,
  error: null,
  sessionExpired: false,

  restore: async () => {
    const current = ++generation;
    const apply = (state: Partial<AuthState>) => {
      if (current === generation) set(state);
    };
    // A new session must never show data cached for the previous one.
    clearCache();
    apply({ status: "loading", user: null, error: null, sessionExpired: false });
    try {
      await useServerStore.getState().refresh();
      const server = selectActiveServer(useServerStore.getState());
      if (!server) return apply({ status: "noServer" });

      const saved = server.users.find((u) => u.id === server.activeUserId);
      if (!saved?.hasSession) return apply({ status: "signedOut" });

      // Health check first, so "server is down" is not mistaken for a bad token.
      await commands.probeServer(server.url, server.allowInvalidCerts);
      try {
        const user = await fetchCurrentUser(server.id, saved.id, server.url);
        apply({ status: "signedIn", user: { id: saved.id, name: user.Name ?? saved.name } });
      } catch (error) {
        if (toAppError(error).kind !== "unauthorized") throw error;
        await commands.clearToken(server.id, saved.id);
        await useServerStore.getState().refresh();
        apply({ status: "signedOut", sessionExpired: true });
      }
    } catch (error) {
      apply({ status: "error", error: toAppError(error) });
    }
  },

  login: async (serverId, username, password) => {
    await commands.login(serverId, username, password);
    await get().restore();
  },

  logout: async (serverId, userId, forget = false) => {
    await commands.logout(serverId, userId, forget);
    await get().restore();
  },

  switchServer: async (serverId) => {
    await commands.setActiveServer(serverId);
    await get().restore();
  },

  switchUser: async (serverId, userId) => {
    await commands.setActiveUser(serverId, userId);
    await get().restore();
  },

  saveServer: async (input) => {
    const editingOther = input.id && input.id !== useServerStore.getState().activeServerId;
    await commands.saveServer(input);
    // Editing an inactive server must not interrupt the current session.
    await (editingOther ? useServerStore.getState().refresh() : get().restore());
  },

  removeServer: async (serverId) => {
    const wasActive = serverId === useServerStore.getState().activeServerId;
    await commands.deleteServer(serverId);
    await (wasActive ? get().restore() : useServerStore.getState().refresh());
  },
}));
