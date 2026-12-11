import { useNavigate } from "react-router";
import { isActive, useCastStore } from "@/lib/store/castStore";
import type { CastOptions } from "@/lib/cast/prepare";
import { useSession } from "./useQuery";

/** Sends a downloaded film to the chosen television and opens the remote control. */
export function usePlayDownloadOnDevice() {
  const { context, serverId } = useSession();
  const navigate = useNavigate();
  return (downloadId: string, options?: CastOptions, replace = false) => {
    const { media, status, preparing, playDownload } = useCastStore.getState();
    // Already there or on its way: just show the controls.
    const there =
      preparing === downloadId || (media?.downloadId === downloadId && isActive(status));
    if (!there) void playDownload(context, serverId, downloadId, options);
    navigate("/remote", { replace });
  };
}
