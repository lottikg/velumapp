import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models/base-item-dto";
import { create } from "zustand";
import { posterRef, type ImageRef } from "@/lib/jellyfin/images";
import { audioFormat, type AudioFormat } from "@/lib/music/format";
import type { AppError } from "@/lib/utils/errors";

const TICKS_PER_SECOND = 10_000_000;
/** Beyond this, "previous" restarts the track instead. */
const RESTART_AFTER_SECONDS = 3;

export interface QueueTrack {
  id: string;
  name: string;
  artist: string;
  albumId: string | null;
  image: ImageRef | null;
  duration: number;
  format: AudioFormat | null;
}

export const queueTrack = (item: BaseItemDto): QueueTrack => ({
  id: item.Id ?? "",
  name: item.Name ?? "",
  artist: item.Artists?.join(", ") || item.AlbumArtist || "",
  albumId: item.AlbumId ?? null,
  image: posterRef(item),
  duration: (item.RunTimeTicks ?? 0) / TICKS_PER_SECOND,
  format: audioFormat(item),
});

interface MusicState {
  queue: QueueTrack[];
  index: number;
  /** What the user wants; the audio element follows it. */
  playing: boolean;
  position: number;
  /** Changes whenever the current track must be loaded from the start. */
  load: number;
  /** A position the audio element still has to go to. */
  seekTo: number | null;
  error: AppError | null;
  play: (queue: QueueTrack[], index: number) => void;
  toggle: () => void;
  pause: () => void;
  next: () => void;
  previous: () => void;
  seek: (seconds: number) => void;
  retry: () => void;
  stop: () => void;
}

export const currentTrack = (s: MusicState): QueueTrack | undefined => s.queue[s.index];

const start = (index: number, load: number) => ({
  index,
  playing: true,
  position: 0,
  seekTo: null,
  error: null,
  load: load + 1,
});

export const useMusicStore = create<MusicState>()((set, get) => ({
  queue: [],
  index: 0,
  playing: false,
  position: 0,
  load: 0,
  seekTo: null,
  error: null,

  play: (queue, index) => {
    if (queue[index]) set({ queue, ...start(index, get().load) });
  },
  toggle: () => {
    const { queue, index, playing, load, error } = get();
    if (!queue[index]) return;
    if (error) set(start(index, load));
    else set({ playing: !playing });
  },
  pause: () => set({ playing: false }),
  next: () => {
    const { queue, index, load } = get();
    if (index + 1 < queue.length) set(start(index + 1, load));
    // End of the queue: ready to play the last track again.
    else set({ playing: false, position: 0, seekTo: 0 });
  },
  previous: () => {
    const { index, load, position } = get();
    if (position > RESTART_AFTER_SECONDS || index === 0) set({ position: 0, seekTo: 0 });
    else set(start(index - 1, load));
  },
  seek: (seconds) => set({ position: seconds, seekTo: seconds }),
  retry: () => set(start(get().index, get().load)),
  stop: () => set({ queue: [], index: 0, playing: false, position: 0, seekTo: null, error: null }),
}));
