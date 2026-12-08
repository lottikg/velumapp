import { Jellyfin, type Api } from "@jellyfin/sdk";
import axios from "axios";
import { version } from "../../../package.json";
import { tauriAdapter } from "./adapter";

// Rust replaces the Authorization header, so these values never reach the server.
const jellyfin = new Jellyfin({
  clientInfo: { name: "Velum", version },
  deviceInfo: { name: "Velum", id: "velum" },
});

/** SDK instance for a signed-in user. It never holds the access token. */
export function createApi(serverId: string, userId: string, baseUrl: string): Api {
  const instance = axios.create({ adapter: tauriAdapter({ serverId, userId, baseUrl }) });
  return jellyfin.createApi(baseUrl, undefined, instance);
}
