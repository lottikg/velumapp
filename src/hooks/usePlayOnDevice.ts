import { useNavigate } from "react-router";
import { isActive, useCastStore } from "@/lib/store/castStore";
import { useSession } from "./useQuery";

/** Sends a video to the chosen television and opens the remote control. */
export function usePlayOnDevice() {
  const { context, serverId } = useSession();
  const navigate = useNavigate();
  return (itemId: string, replace = false) => {
    const { media, status, preparing, play } = useCastStore.getState();
    // Already there or on its way: just show the controls.
    const there = preparing === itemId || (media?.itemId === itemId && isActive(status));
    if (!there) void play(context, serverId, itemId);
    navigate("/remote", { replace });
  };
}
