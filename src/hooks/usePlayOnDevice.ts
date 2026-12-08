import { useNavigate } from "react-router";
import { isActive, useCastStore } from "@/lib/store/castStore";
import { useSession } from "./useQuery";

/** Sends a video to the chosen television and opens the remote control. */
export function usePlayOnDevice() {
  const { context, serverId } = useSession();
  const navigate = useNavigate();
  return (itemId: string, replace = false) => {
    const { media, status, play } = useCastStore.getState();
    // Already there: just show the controls.
    if (media?.itemId !== itemId || !isActive(status)) void play(context, serverId, itemId);
    navigate("/remote", { replace });
  };
}
