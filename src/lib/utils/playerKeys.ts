export type PlayerAction =
  | "togglePlay"
  | "seekBack"
  | "seekForward"
  | "volumeUp"
  | "volumeDown"
  | "toggleMute"
  | "toggleFullscreen"
  | "nextSubtitle"
  | "nextAudio"
  | "exitFullscreen";

const KEYS: Record<string, PlayerAction> = {
  " ": "togglePlay",
  arrowleft: "seekBack",
  arrowright: "seekForward",
  arrowup: "volumeUp",
  arrowdown: "volumeDown",
  m: "toggleMute",
  f: "toggleFullscreen",
  s: "nextSubtitle",
  a: "nextAudio",
  escape: "exitFullscreen",
};

type KeyPress = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "repeat">;

export function actionFor(event: KeyPress): PlayerAction | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const action = KEYS[event.key.toLowerCase()] ?? null;
  // Holding a key may seek or change the volume, but not flip toggles.
  const repeatable =
    action === "seekBack" ||
    action === "seekForward" ||
    action === "volumeUp" ||
    action === "volumeDown";
  return event.repeat && !repeatable ? null : action;
}

/** The option after `current`, wrapping around. */
export function nextOf<T>(options: T[], current: T): T {
  return options[(options.indexOf(current) + 1) % options.length];
}
