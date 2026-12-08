/** Mirrors the records of `src-tauri/src/downloads.rs`. */
import type { MediaSourceInfo } from "@jellyfin/sdk/lib/generated-client/models/media-source-info";
import type { Segment } from "@/lib/jellyfin/segments";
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
}
