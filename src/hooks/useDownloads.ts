import { listen } from "@tauri-apps/api/event";
import { useEffect } from "react";
import { useDownloadStore } from "@/lib/store/downloadStore";
import { selectActiveServer, useServerStore } from "@/lib/store/serverStore";

/** The saved user of the active server. Known even when it is unreachable. */
export function useAccount() {
  const serverId = useServerStore((s) => selectActiveServer(s)?.id);
  const userId = useServerStore((s) => {
    const server = selectActiveServer(s);
    const user = server?.users.find((u) => u.id === server.activeUserId);
    return user?.hasSession ? user.id : undefined;
  });
  return serverId && userId ? { serverId, userId } : null;
}

/** Downloads of the current user, kept up to date by events from Rust. */
export function useDownloads() {
  const account = useAccount();
  const items = useDownloadStore((s) => s.items);
  const { serverId, userId } = account ?? {};

  useEffect(() => {
    if (!serverId || !userId) return;
    const load = () => void useDownloadStore.getState().load(serverId, userId).catch(() => {});
    load();
    const unlisten = listen("downloads-changed", load);
    return () => void unlisten.then((stop) => stop()).catch(() => {});
  }, [serverId, userId]);

  return account ? items : [];
}
