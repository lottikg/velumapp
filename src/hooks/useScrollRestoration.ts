import { useCallback, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router";

const positions = new Map<string, number>();

/** Returns to the previous scroll position when the user navigates back. */
export function useScrollRestoration<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const { key, pathname } = useLocation();
  const type = useNavigationType();

  useLayoutEffect(() => {
    // Changing filters replaces the entry on the same page: stay where we are.
    if (type === "REPLACE") return;
    if (ref.current) ref.current.scrollTop = type === "POP" ? (positions.get(key) ?? 0) : 0;
  }, [key, pathname, type]);

  const onScroll = useCallback(() => {
    if (ref.current) positions.set(key, ref.current.scrollTop);
  }, [key]);

  return { ref, onScroll };
}
