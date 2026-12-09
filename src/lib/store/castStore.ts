import { create } from "zustand";
import { castCommand, castPlay, type CastDevice, type CastStatus } from "@/lib/cast/commands";
import { prepareCast, trackId, type CastMedia, type CastOptions } from "@/lib/cast/prepare";
import type { Context } from "@/lib/jellyfin/items";
import { toAppError, type AppError } from "@/lib/utils/errors";
import { useUiStore } from "./uiStore";

interface CastStore {
  /** The chosen television. While set, videos play there and not here. */
  device: CastDevice | null;
  media: CastMedia | null;
  status: CastStatus | null;
  /** When `status` arrived, to count time between updates. */
  receivedAt: number;
  /** The item being prepared. */
  preparing: string | null;
  error: AppError | null;
  connect: (device: CastDevice) => void;
  disconnect: () => void;
  play: (
    context: Context,
    serverId: string,
    itemId: string,
    options?: CastOptions,
  ) => Promise<void>;
  setSubtitle: (index: number | null) => void;
  setStatus: (status: CastStatus) => void;
}

/** Only the latest request to play may take effect. */
let generation = 0;

export const isActive = (status: CastStatus | null) =>
  !!status && status.state !== "ended" && status.state !== "failed";

export const useCastStore = create<CastStore>()((set, get) => ({
  device: null,
  media: null,
  status: null,
  receivedAt: 0,
  preparing: null,
  error: null,

  connect: (device) => set({ device, error: null }),

  disconnect: () => {
    generation++;
    void castCommand({ type: "stop" }).catch(() => {});
    set({ device: null, media: null, status: null, preparing: null, error: null });
  },

  play: async (context, serverId, itemId, options = {}) => {
    const { device } = get();
    if (!device) return;
    const current = ++generation;
    set({ preparing: itemId, error: null });
    try {
      const { subtitleStyle, castSubtitleOffset } = useUiStore.getState();
      const { media, request } = await prepareCast(
        context,
        itemId,
        options,
        subtitleStyle,
        castSubtitleOffset,
      );
      if (current !== generation) return;
      // Set first, so the updates about this request find their description.
      set({ media, status: null });
      await castPlay(serverId, context.userId, device.id, request);
      if (current === generation) set({ preparing: null });
    } catch (error) {
      if (current === generation) set({ preparing: null, error: toAppError(error) });
    }
  },

  setSubtitle: (index) => {
    const { media } = get();
    if (!media) return;
    set({ media: { ...media, subtitleIndex: index } });
    void castCommand({ type: "subtitle", id: trackId(index) }).catch(() => {});
  },

  setStatus: (status) => {
    // Updates about a replaced video are of no interest.
    if (status.loadId === get().media?.loadId) set({ status, receivedAt: Date.now() });
  },
}));
