import { getCurrentWindow } from "@tauri-apps/api/window";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Fullscreen of the application window (the webview's own fullscreen does not
 * resize the window). Restored when the player closes.
 */
export function useFullscreen() {
  const [fullscreen, setFullscreen] = useState(false);
  const current = useRef(false);

  const set = useCallback((value: boolean) => {
    if (current.current === value) return;
    current.current = value;
    setFullscreen(value);
    void getCurrentWindow().setFullscreen(value);
  }, []);

  useEffect(() => () => set(false), [set]);

  return {
    fullscreen,
    toggle: useCallback(() => set(!current.current), [set]),
    exit: useCallback(() => set(false), [set]),
  };
}
