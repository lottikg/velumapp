import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import type { StreamSession } from "@/lib/jellyfin/playback";
import type { Download, NewDownload } from "./types";

export const listDownloads = (serverId: string, userId: string) =>
  invoke<Download[]>("list_downloads", { serverId, userId });

export const startDownload = (serverId: string, userId: string, request: NewDownload) =>
  invoke<Download>("start_download", { serverId, userId, request });

export const pauseDownload = (id: string) => invoke<void>("pause_download", { id });
export const resumeDownload = (id: string) => invoke<void>("resume_download", { id });
export const deleteDownload = (id: string) => invoke<void>("delete_download", { id });
export const openDownload = (id: string) => invoke<StreamSession>("open_download", { id });

export const saveDownloadProgress = (id: string, positionTicks: number, played: boolean) =>
  invoke<void>("save_download_progress", { id, positionTicks, played });

export const markDownloadSynced = (
  id: string,
  seen: number,
  positionTicks: number,
  played: boolean,
) => invoke<void>("mark_download_synced", { id, seen, positionTicks, played });

export const recordDownloadPlay = (id: string, at: number) =>
  invoke<void>("record_download_play", { id, at });

export const markPlaysSynced = (id: string, count: number) =>
  invoke<void>("mark_plays_synced", { id, count });

export const countDownloads = (serverId: string, userId?: string) =>
  invoke<number>("count_downloads", { serverId, userId });

export const releaseDownloads = (serverId: string, deleteFiles: boolean, userId?: string) =>
  invoke<void>("release_downloads", { serverId, userId, deleteFiles });

export const getDownloadDir = () => invoke<string>("get_download_dir");
export const chooseDownloadDir = () => invoke<string>("choose_download_dir");

export const posterUrl = (downloadId: string) =>
  convertFileSrc(`download/${downloadId}`, "velum-img");
