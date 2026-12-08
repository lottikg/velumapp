import { useEffect } from "react";
import { syncProgress } from "@/lib/downloads/sync";
import { useAuthStore } from "@/lib/store/authStore";
import { selectActiveServer, useServerStore } from "@/lib/store/serverStore";
import { useJellyfin } from "./useJellyfin";

/** While signed in, exchanges offline progress with the server. */
export function useSyncProgress() {
  const api = useJellyfin();
  const userId = useAuthStore((s) => s.user?.id);
  const serverId = useServerStore((s) => selectActiveServer(s)?.id);

  useEffect(() => {
    // Best effort: it runs again next time.
    if (api && userId && serverId) void syncProgress({ api, userId }, serverId).catch(() => {});
    // `api` is rebuilt with the same account; the ids identify it.
  }, [userId, serverId]);
}
