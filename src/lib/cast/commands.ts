/** Mirrors `src-tauri/src/commands/cast.rs`. */
import { invoke } from "@tauri-apps/api/core";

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
  state: CastState;
  deviceName: string;
  itemId: string;
  title: string;
  currentTime: number;
  detail: string | null;
}

export interface CastRequest {
  itemId: string;
  mediaSourceId: string;
  playSessionId: string | null;
  path: string;
  hls: boolean;
  container: string | null;
  title: string;
  startSeconds: number;
}

export const discoverDevices = () => invoke<CastDevice[]>("discover_cast_devices");

export const castPlay = (
  serverId: string,
  userId: string,
  deviceId: string,
  request: CastRequest,
) => invoke<void>("cast_play", { serverId, userId, deviceId, request });

export const castCommand = (command: "play" | "pause" | "stop") =>
  invoke<void>("cast_command", { command });

export const getCastStatus = () => invoke<CastStatus | null>("get_cast_status");
