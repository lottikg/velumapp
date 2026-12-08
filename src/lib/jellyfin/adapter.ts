import { invoke } from "@tauri-apps/api/core";
import axios, { AxiosError, type AxiosAdapter, type AxiosResponse } from "axios";

interface Session {
  serverId: string;
  userId: string;
  baseUrl: string;
}

interface NativeResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

/**
 * Axios adapter that sends requests through Rust, which adds the token. Only
 * text bodies are supported; binary content will need its own path.
 */
export function tauriAdapter({ serverId, userId, baseUrl }: Session): AxiosAdapter {
  return async (config) => {
    const url = axios.getUri(config);
    if (!url.startsWith(`${baseUrl}/`)) {
      throw new AxiosError(`URL outside the server: ${url}`, AxiosError.ERR_BAD_REQUEST, config);
    }

    let native: NativeResponse;
    try {
      native = await invoke<NativeResponse>("jellyfin_request", {
        serverId,
        userId,
        request: {
          method: config.method ?? "get",
          path: url.slice(baseUrl.length),
          // `toJSON` already drops empty values.
          headers: Object.fromEntries(
            Object.entries(config.headers.toJSON()).map(([name, value]) => [name, String(value)]),
          ),
          body: typeof config.data === "string" ? config.data : null,
        },
      });
    } catch (cause) {
      const error = new AxiosError("Request failed", AxiosError.ERR_NETWORK, config);
      error.cause = cause as Error;
      throw error;
    }

    const response: AxiosResponse = {
      data: native.body,
      status: native.status,
      statusText: "",
      headers: native.headers,
      config,
    };
    // Custom adapters are responsible for rejecting error statuses.
    if (config.validateStatus && !config.validateStatus(native.status)) {
      throw new AxiosError(
        `Request failed with status ${native.status}`,
        AxiosError.ERR_BAD_RESPONSE,
        config,
        undefined,
        response,
      );
    }
    return response;
  };
}
