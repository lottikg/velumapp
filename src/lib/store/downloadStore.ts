import { create } from "zustand";
import { listDownloads } from "@/lib/downloads/commands";
import type { Download } from "@/lib/downloads/types";

interface DownloadState {
  /** `serverId|userId` the items belong to. */
  account: string | null;
  items: Download[];
  load: (serverId: string, userId: string) => Promise<void>;
}

export const useDownloadStore = create<DownloadState>()((set, get) => ({
  account: null,
  items: [],
  load: async (serverId, userId) => {
    const account = `${serverId}|${userId}`;
    // Never show another user's list, not even while loading.
    if (get().account !== account) set({ account, items: [] });
    const items = await listDownloads(serverId, userId);
    if (get().account === account) set({ items });
  },
}));
