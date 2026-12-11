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

/** Steps on each side of the saved offset that the device is told about when it loads. */
export const VARIANT_RADIUS = 5;

const stepsOf = (seconds: number) => Math.round(seconds / SYNC_STEP);
const secondsOf = (steps: number) => Math.round(steps * SYNC_STEP * 10) / 10;

/**
 * The time shifts of the subtitle that are declared to the device on loading, around the saved
 * one. Changing among them is a change of the active track, with no reload; going past them
 * loads again, with the window centered on the new value.
 */
export function variantOffsets(center: number): number[] {
  const middle = stepsOf(center);
  const limit = stepsOf(MAX_SUBTITLE_OFFSET);
  const offsets: number[] = [];
  for (let step = middle - VARIANT_RADIUS; step <= middle + VARIANT_RADIUS; step++) {
    if (Math.abs(step) <= limit) offsets.push(secondsOf(step));
  }
  return offsets;
}

/** Whether `offset` is one of those the device already has. */
export const isLoaded = (loaded: number[], offset: number) =>
  loaded.some((o) => stepsOf(o) === stepsOf(offset));

/**
 * Track number of a subtitle at a time shift. Derived from both, so that the sender and the
 * device agree without a table; one thousand per subtitle leaves room for the 201 shifts.
 */
export const variantId = (subtitleIndex: number, offset: number) =>
  (subtitleIndex + 1) * 1000 + 500 + stepsOf(offset);
