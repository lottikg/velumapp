import { useMemo } from "react";
import { createApi } from "@/lib/jellyfin/client";
import { useAuthStore } from "@/lib/store/authStore";
import { selectActiveServer, useServerStore } from "@/lib/store/serverStore";

/** SDK instance for the current session, or `null` when signed out. */
export function useJellyfin() {
  const server = useServerStore(selectActiveServer);
  const userId = useAuthStore((s) => s.user?.id);
  const serverId = server?.id;
  const url = server?.url;
  return useMemo(
    () => (serverId && url && userId ? createApi(serverId, userId, url) : null),
    [serverId, url, userId],
  );
}
