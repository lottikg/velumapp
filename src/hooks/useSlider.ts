import { useEffect, useRef, useState } from "react";

/**
 * A slider that follows the television, but while being dragged shows the new
 * value and sends it only once the hand stops.
 */
export function useSlider(actual: number, commit: (value: number) => void) {
  const [dragged, setDragged] = useState<number | null>(null);
  const latest = useRef(commit);
  latest.current = commit;
  useEffect(() => {
    if (dragged === null) return;
    const timer = setTimeout(() => {
      latest.current(dragged);
      // Long enough for the television to report the new value.
      setTimeout(() => setDragged((v) => (v === dragged ? null : v)), 1500);
    }, 250);
    return () => clearTimeout(timer);
  }, [dragged]);
  return [dragged ?? actual, setDragged] as const;
}
