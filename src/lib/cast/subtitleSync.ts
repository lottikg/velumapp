import { MAX_SUBTITLE_OFFSET } from "@/lib/store/uiStore";

export const SYNC_STEP = 0.2;

/**
 * The next multiple of the step in a direction, so that zero stays reachable
 * from any saved value.
 */
export function stepOffset(seconds: number, direction: 1 | -1): number {
  // The tolerance absorbs binary fractions such as 0.6000000000000001.
  const steps = seconds / SYNC_STEP;
  const next =
    direction > 0 ? Math.floor(steps + 1e-6) + 1 : Math.ceil(steps - 1e-6) - 1;
  const value = Math.round(next * SYNC_STEP * 10) / 10;
  return Math.min(MAX_SUBTITLE_OFFSET, Math.max(-MAX_SUBTITLE_OFFSET, value));
}
