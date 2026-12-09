/** Mirrors `src-tauri/src/commands/cast.rs`. */
import { invoke } from "@tauri-apps/api/core";
import type { TextTrackStyle } from "./textStyle";

export interface CastDevice {
  id: string;
  name: string;
  model: string;
}

export type CastState =
  | "connecting"
  | "loading"
  | "buffering"
  | "playing"
  | "paused"
  | "ended"
  | "failed";

export interface CastStatus {
  /** Which request this is about. */
  loadId: string;
  state: CastState;
  deviceName: string;
  currentTime: number;
  duration: number | null;
  volume: number;
  muted: boolean;
  detail: string | null;
}

export interface CastRequest {
  loadId: string;
  itemId: string;
  mediaSourceId: string;
  playSessionId: string | null;
  path: string;
  hls: boolean;
  container: string | null;
  title: string;
  startSeconds: number;
  subtitles: { id: number; path: string; name: string; language: string }[];
  activeSubtitle: number | null;
  textStyle: TextTrackStyle;
}

export type CastCommand =
  | { type: "play" | "pause" | "stop" }
  | { type: "seek"; position: number }
  | { type: "volume"; level: number }
  | { type: "muted"; muted: boolean }
  | { type: "subtitle"; id: number | null }
  | { type: "textStyle"; style: TextTrackStyle };

export const discoverDevices = () => invoke<CastDevice[]>("discover_cast_devices");

export const castPlay = (
  serverId: string,
  userId: string,
  deviceId: string,
  request: CastRequest,
) => invoke<void>("cast_play", { serverId, userId, deviceId, request });

export const castCommand = (command: CastCommand) => invoke<void>("cast_command", { command });
