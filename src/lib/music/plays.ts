/** When a song heard from the disk counts as a play. */

/** Half of the song, but never more than four minutes. */
const MAX_NEEDED_SECONDS = 240;
const UNKNOWN_DURATION_SECONDS = 30;
/** A step larger than this between updates is a jump, not listening. */
const MAX_STEP_SECONDS = 2;

export function secondsNeeded(duration: number): number {
  if (!(duration > 0)) return UNKNOWN_DURATION_SECONDS;
  return Math.min(duration / 2, MAX_NEEDED_SECONDS);
}

/** Adds up the time really listened to, ignoring seeks. */
export class Listening {
  private heard = 0;
  private last: number | null = null;
  private counted = false;
  private readonly needed: number;

  constructor(duration: number) {
    this.needed = secondsNeeded(duration);
  }

  /** At each position update; true once, when the song counts as a play. */
  tick(position: number): boolean {
    if (this.counted) return false;
    if (this.last !== null) {
      const step = position - this.last;
      if (step > 0 && step <= MAX_STEP_SECONDS) this.heard += step;
    }
    this.last = position;
    if (this.heard < this.needed) return false;
    this.counted = true;
    return true;
  }
}
