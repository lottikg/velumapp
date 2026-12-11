import { create } from "zustand";
import { castCommand, castPlay, type CastDevice, type CastStatus } from "@/lib/cast/commands";
import { prepareDownloadCast } from "@/lib/cast/download";
import { listDownloads } from "@/lib/downloads/commands";
import { prepareCast, type CastMedia, type CastOptions } from "@/lib/cast/prepare";
import { isLoaded, variantId } from "@/lib/cast/subtitleSync";
import type { Context } from "@/lib/jellyfin/items";
import type { ReportTarget } from "@/lib/jellyfin/progress";
import { prepareMusicCast } from "@/lib/music/cast";
import { toAppError, type AppError } from "@/lib/utils/errors";
import { useMusicStore, type QueueTrack } from "./musicStore";
import { useUiStore } from "./uiStore";

interface CastStore {
  /** The chosen television. While set, videos play there and not here. */
  device: CastDevice | null;
  media: CastMedia | null;
  /** The song on the device, when it is music and not a video. */
  track: { loadId: string; key: string; target: ReportTarget } | null;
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
  /** Plays a downloaded film from the disk, whether or not the server answers. */
  playDownload: (
    context: Context,
    serverId: string,
    downloadId: string,
    options?: CastOptions,
  ) => Promise<void>;
  /** Plays a song on the device, replacing what it was doing. */
  playTrack: (
    context: Context,
    serverId: string,
    track: QueueTrack & { key: string },
    startSeconds: number,
    /** Converted by the server instead of sent as it is. */
    forceTranscode?: boolean,
  ) => Promise<{ target: ReportTarget; error: null } | { target: null; error: AppError }>;
  /** Turns the subtitle off. Another one is a new load, as its file is not on the device. */
  hideSubtitle: () => void;
  /** Moves the subtitle in time. False if the device lacks that shift and the video must load again. */
  setSubtitleOffset: (offset: number) => boolean;
  setStatus: (status: CastStatus) => void;
}

/** Only the latest request to play may take effect. */
let generation = 0;

export const isActive = (status: CastStatus | null) =>
  !!status && status.state !== "ended" && status.state !== "failed";

export const useCastStore = create<CastStore>()((set, get) => ({
  device: null,
  media: null,
  track: null,
  status: null,
  receivedAt: 0,
  preparing: null,
  error: null,

  connect: (device) => set({ device, error: null }),

  disconnect: () => {
    generation++;
    void castCommand({ type: "stop" }).catch(() => {});
    set({ device: null, media: null, track: null, status: null, preparing: null, error: null });
  },

  play: async (context, serverId, itemId, options = {}) => {
    const { device } = get();
    if (!device) return;
    const current = ++generation;
    // The device is about to be taken by the video.
    useMusicStore.getState().pause();
    set({ preparing: itemId, track: null, error: null });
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

  playDownload: async (context, serverId, downloadId, options = {}) => {
    const { device } = get();
    if (!device) return;
    const current = ++generation;
    useMusicStore.getState().pause();
    set({ preparing: downloadId, track: null, error: null });
    try {
      const download = (await listDownloads(serverId, context.userId)).find(
        (d) => d.id === downloadId,
      );
      if (!download) throw { kind: "notFound", message: downloadId };
      const { subtitleStyle, castSubtitleOffset } = useUiStore.getState();
      const { media, request } = prepareDownloadCast(
        download,
        options,
        subtitleStyle,
        castSubtitleOffset,
      );
      if (current !== generation) return;
      set({ media, status: null });
      await castPlay(serverId, context.userId, device.id, request);
      if (current === generation) set({ preparing: null });
    } catch (error) {
      if (current === generation) set({ preparing: null, error: toAppError(error) });
    }
  },

  playTrack: async (context, serverId, track, startSeconds, forceTranscode) => {
    const { device } = get();
    const current = ++generation;
    try {
      if (!device) throw new Error("no device");
      const { loadId, target, request } = await prepareMusicCast(
        context,
        track,
        startSeconds,
        forceTranscode,
      );
      if (current !== generation) throw new Error("replaced");
      // Set first, so the updates about this song find it.
      set({ track: { loadId, key: track.key, target }, media: null, status: null, preparing: null, error: null });
      await castPlay(serverId, context.userId, device.id, request);
      return { target, error: null };
    } catch (error) {
      return { target: null, error: toAppError(error) };
    }
  },

  hideSubtitle: () => {
    const { media } = get();
    if (!media) return;
    set({ media: { ...media, subtitleIndex: null, subtitleOffsets: [] } });
    void castCommand({ type: "subtitle", id: null }).catch(() => {});
  },

  setSubtitleOffset: (offset) => {
    const { media } = get();
    if (!media || media.subtitleIndex === null || !isLoaded(media.subtitleOffsets, offset)) {
      return false;
    }
    void castCommand({ type: "subtitle", id: variantId(media.subtitleIndex, offset) }).catch(
      () => {},
    );
    return true;
  },

  setStatus: (status) => {
    // Updates about a replaced video or song are of no interest.
    const { media, track } = get();
    if (status.loadId === media?.loadId || status.loadId === track?.loadId) {
      set({ status, receivedAt: Date.now() });
    }
  },
}));
