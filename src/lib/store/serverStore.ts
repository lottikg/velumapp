import { create } from "zustand";
import * as commands from "@/lib/jellyfin/commands";
import type { Server, ServersState } from "@/types";

/** Mirror of the configuration owned by Rust; not persisted here. */
export const useServerStore = create<ServersState & { refresh: () => Promise<void> }>()((set) => ({
  servers: [],
  activeServerId: null,
  refresh: async () => set(await commands.getServers()),
}));

export const selectActiveServer = (state: ServersState): Server | undefined =>
  state.servers.find((s) => s.id === state.activeServerId);
