import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect } from "react";
import { useSession } from "@/hooks/useQuery";
import { markLibraryStale } from "@/lib/store/queryCache";

/** Coming back to the window after this long checks the library again. */
const AWAY_MS = 30_000;

/**
 * Keeps what is on screen in step with the server's library: Rust holds a
 * connection that says when it changes, and returning to the window checks
 * again. Renders nothing.
 */
export function LibraryWatcher() {
  const { context, serverId } = useSession();
  const { userId } = context;

  useEffect(() => {
    void invoke("watch_library", { serverId, userId }).catch(() => {});
    const changed = listen("library-changed", () => markLibraryStale());

    let left = 0;
    const leave = () => {
      if (document.visibilityState === "hidden") left = Date.now();
    };
    const back = () => {
      if (document.visibilityState === "visible" && left && Date.now() - left > AWAY_MS) {
        markLibraryStale();
      }
      left = 0;
    };
    document.addEventListener("visibilitychange", leave);
    document.addEventListener("visibilitychange", back);

    return () => {
      document.removeEventListener("visibilitychange", leave);
      document.removeEventListener("visibilitychange", back);
      void changed.then((stop) => stop()).catch(() => {});
      void invoke("unwatch_library").catch(() => {});
    };
  }, [serverId, userId]);

  return null;
}
