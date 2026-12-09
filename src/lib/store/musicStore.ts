import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models/base-item-dto";
import { create } from "zustand";
import { posterRef, type ImageRef } from "@/lib/jellyfin/images";
import { audioFormat, type AudioFormat } from "@/lib/music/format";
import {
  append,
  entries,
  insertNext,
  restoreOrder,
  shuffled,
  shuffleUpcoming,
  type Entry,
} from "@/lib/music/queue";
import type { AppError } from "@/lib/utils/errors";
import { REPEAT_MODES, useUiStore } from "./uiStore";

const TICKS_PER_SECOND = 10_000_000;
/** Beyond this, "previous" restarts the track instead. */
const RESTART_AFTER_SECONDS = 3;

export interface QueueTrack {
  id: string;
  name: string;
  artist: string;
  album: string;
  albumId: string | null;
  image: ImageRef | null;
  duration: number;
  format: AudioFormat | null;
  /** Set when the song plays from a download, with or without the server. */
  local?: { downloadId: string; file: string };
}

export const queueTrack = (item: BaseItemDto): QueueTrack => ({
  id: item.Id ?? "",
  name: item.Name ?? "",
  artist: item.Artists?.join(", ") || item.AlbumArtist || "",
  albumId: item.AlbumId ?? null,
  album: item.Album ?? "",
  image: posterRef(item),
  duration: (item.RunTimeTicks ?? 0) / TICKS_PER_SECOND,
  format: audioFormat(item),
});

interface MusicState {
  queue: Entry<QueueTrack>[];
  index: number;
  /** What the user wants; the audio element follows it. */
  playing: boolean;
  position: number;
  /** Changes whenever the current track must be loaded from the start. */
  load: number;
  /** A position the audio element still has to go to. */
  seekTo: number | null;
  error: AppError | null;
  /** Replaces the queue. Without an index, any track may come first. */
  play: (tracks: QueueTrack[], index?: number) => void;
  playNext: (tracks: QueueTrack[]) => void;
  enqueue: (tracks: QueueTrack[]) => void;
  jump: (index: number) => void;
  remove: (key: string) => void;
  clearUpcoming: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  toggle: () => void;
  pause: () => void;
  next: () => void;
  /** The track played to its end. */
  ended: () => void;
  previous: () => void;
  seek: (seconds: number) => void;
  retry: () => void;
  stop: () => void;
}

export const currentTrack = (s: MusicState): Entry<QueueTrack> | undefined => s.queue[s.index];

const start = (index: number, load: number) => ({
  index,
  playing: true,
  position: 0,
  seekTo: null,
  error: null,
  load: load + 1,
});

const EMPTY = { queue: [], index: 0, playing: false, position: 0, seekTo: null, error: null };

export const useMusicStore = create<MusicState>()((set, get) => ({
  ...EMPTY,
  load: 0,

  play: (tracks, index) => {
    const { musicShuffle } = useUiStore.getState();
    const first = index ?? (musicShuffle ? Math.floor(Math.random() * tracks.length) : 0);
    if (!tracks[first]) return;
    const queue = entries(tracks);
    if (!musicShuffle) return set({ queue, ...start(first, get().load) });
    // The chosen track first, then all the others in any order.
    const rest = queue.filter((_, i) => i !== first);
    set({ queue: [queue[first], ...shuffled(rest)], ...start(0, get().load) });
  },
  playNext: (tracks) => {
    const { queue, index, play } = get();
    if (!queue.length) return play(tracks, 0);
    set({ queue: insertNext(queue, index, tracks) });
  },
  enqueue: (tracks) => {
    const { queue, play } = get();
    if (!queue.length) return play(tracks, 0);
    set({ queue: append(queue, tracks) });
  },
  jump: (index) => {
    if (get().queue[index]) set(start(index, get().load));
  },
  remove: (key) => {
    const { queue, index, playing, load } = get();
    const at = queue.findIndex((e) => e.key === key);
    if (at < 0) return;
    const left = queue.filter((_, i) => i !== at);
    if (!left.length) return set(EMPTY);
    if (at !== index) return set({ queue: left, index: at < index ? index - 1 : index });
    // Removing the current track moves on to the one that takes its place.
    const next = Math.min(index, left.length - 1);
    set({ queue: left, ...start(next, load), playing: playing && next === index });
  },
  clearUpcoming: () => set({ queue: get().queue.slice(0, get().index + 1) }),
  toggleShuffle: () => {
    const { musicShuffle } = useUiStore.getState();
    useUiStore.setState({ musicShuffle: !musicShuffle });
    const { queue, index } = get();
    if (!queue.length) return;
    set(
      musicShuffle ? restoreOrder(queue, index) : { queue: shuffleUpcoming(queue, index) },
    );
  },
  cycleRepeat: () => {
    const { musicRepeat } = useUiStore.getState();
    const next = REPEAT_MODES[(REPEAT_MODES.indexOf(musicRepeat) + 1) % REPEAT_MODES.length];
    useUiStore.setState({ musicRepeat: next });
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
    else if (useUiStore.getState().musicRepeat === "all") set(start(0, load));
    // End of the queue: ready to play the last track again.
    else set({ playing: false, position: 0, seekTo: 0 });
  },
  ended: () => {
    const { index, load, next } = get();
    if (useUiStore.getState().musicRepeat === "one") set(start(index, load));
    else next();
  },
  previous: () => {
    const { index, load, position } = get();
    if (position > RESTART_AFTER_SECONDS || index === 0) set({ position: 0, seekTo: 0 });
    else set(start(index - 1, load));
  },
  seek: (seconds) => set({ position: seconds, seekTo: seconds }),
  retry: () => set(start(get().index, get().load)),
  stop: () => set(EMPTY),
}));
