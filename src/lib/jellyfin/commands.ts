/** Typed wrappers for the Rust commands. */
import { invoke } from "@tauri-apps/api/core";
import type { ServerInfo, ServerInput, ServersState } from "@/types";

export const getServers = () => invoke<ServersState>("get_servers");

export const probeServer = (url: string, allowInvalidCerts: boolean) =>
  invoke<ServerInfo>("probe_server", { url, allowInvalidCerts });

export const saveServer = (server: ServerInput) => invoke<string>("save_server", { server });

export const deleteServer = (id: string) => invoke<void>("delete_server", { id });

export const setActiveServer = (id: string) => invoke<void>("set_active_server", { id });

export const login = (serverId: string, username: string, password: string) =>
  invoke<string>("login", { serverId, username, password });

export const logout = (serverId: string, userId: string, forget: boolean) =>
  invoke<void>("logout", { serverId, userId, forget });

export const setActiveUser = (serverId: string, userId: string) =>
  invoke<void>("set_active_user", { serverId, userId });

export const clearToken = (serverId: string, userId: string) =>
  invoke<void>("clear_token", { serverId, userId });
