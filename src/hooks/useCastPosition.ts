import { useEffect, useState } from "react";
import { useCastStore } from "@/lib/store/castStore";

/** The position on the television, advanced between its updates. */
export function useCastPosition(): number {
  const status = useCastStore((s) => s.status);
  const receivedAt = useCastStore((s) => s.receivedAt);
  const [now, setNow] = useState(Date.now);
  const playing = status?.state === "playing";

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [playing]);

  if (!status) return 0;
  const elapsed = playing ? Math.max(0, now - receivedAt) / 1000 : 0;
  return status.currentTime + elapsed;
}
