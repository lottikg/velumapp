/** Mirrors the records of `src-tauri/src/downloads.rs`. */
import type { MediaSourceInfo } from "@jellyfin/sdk/lib/generated-client/models/media-source-info";
import type { ImageRef } from "@/lib/jellyfin/images";
import type { Segment } from "@/lib/jellyfin/segments";
import type { AudioFormat } from "@/lib/music/format";
import type { AppError } from "@/lib/utils/errors";

export type DownloadKind = "original" | "converted";
export type DownloadStatus = "queued" | "downloading" | "paused" | "failed" | "completed";

export interface DownloadSubtitle {
  index: number;
  label: string;
  language: string;
  path: string;
  /** Name inside the download folder. */
  file?: string;
}

/** Everything needed to list and play the item without the server. */
export interface DownloadMeta {
  name: string;
  seriesName?: string;
  season?: number;
  episode?: number;
  year?: number;
  runtimeTicks: number;
  audioIndex: number | null;
  audioLabel?: string;
  source: MediaSourceInfo;
  segments: Segment[];
}

/** Where a song is kept; its details are a `TrackMeta`. */
export interface MusicInfo {
  artist: string;
  album: string;
  coverItemId: string | null;
}

/** What a downloaded song needs to be listed and played without the server. */
export interface TrackMeta {
  name: string;
  artist: string;
  album: string;
  albumId: string | null;
  image: ImageRef | null;
  /** Seconds. */
  duration: number;
  format: AudioFormat | null;
  track: number | null;
  disc: number | null;
}

export interface NewDownload {
  itemId: string;
  mediaSourceId: string;
  playSessionId: string | null;
  kind: DownloadKind;
  path: string;
  container: string | null;
  title: string;
  subtitles: DownloadSubtitle[];
  meta: DownloadMeta;
  positionTicks: number;
  played: boolean;
  music?: MusicInfo;
  /** Converted for the Chromecast (the video made again), not for this app's player. */
  forTv?: boolean;
}

export interface Download {
  id: string;
  itemId: string;
  mediaSourceId: string;
  kind: DownloadKind;
  folder: string;
  videoFile: string;
  subtitles: DownloadSubtitle[];
  meta: DownloadMeta;
  status: DownloadStatus;
  error: AppError | null;
  bytesDone: number;
  bytesTotal: number | null;
  partsDone: number;
  partsTotal: number;
  positionTicks: number;
  played: boolean;
  updatedAt: number;
  dirty: boolean;
  createdAt: number;
  /** Set for a song, whose `meta` is then a `TrackMeta`. */
  music: MusicInfo | null;
  /** Plays of a song heard from the disk, not yet told to the server. */
  pendingPlays: number;
  lastPlayedAt: number;
  /** A converted version made for the Chromecast. */
  forTv: boolean;
}
