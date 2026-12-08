import { useEffect, useRef, type RefObject } from "react";
import { useUiStore } from "@/lib/store/uiStore";
import { positionCss, resolveStyle, textCss } from "@/lib/utils/subtitleStyle";

/**
 * Draws the active cues of the selected track. The track itself stays "hidden",
 * because native cue styling cannot control position or contour reliably.
 */
export function SubtitleOverlay({
  videoRef,
  subtitle,
  raised,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  subtitle: number | null;
  /** Whether the player controls are on screen. */
  raised: boolean;
}) {
  const style = resolveStyle(useUiStore((s) => s.subtitleStyle));
  const box = useRef<HTMLDivElement>(null);
  const css = textCss(style);

  useEffect(() => {
    const video = videoRef.current;
    const track = Array.from(video?.textTracks ?? []).find((t) => t.id === String(subtitle));
    const container = box.current!;
    if (!track) return;
    const draw = () => {
      const cues = Array.from(track.activeCues ?? []) as VTTCue[];
      container.replaceChildren(
        ...cues.map((cue) => {
          const line = document.createElement("span");
          // Parsed by the browser's WebVTT parser: keeps italics, runs nothing.
          line.append(cue.getCueAsHTML());
          line.className = "subtitle-cue";
          return line;
        }),
      );
    };
    draw();
    track.addEventListener("cuechange", draw);
    return () => {
      track.removeEventListener("cuechange", draw);
      container.replaceChildren();
    };
  }, [videoRef, subtitle]);

  return (
    <div className="pointer-events-none absolute inset-0 [container-type:size]">
      <div
        ref={box}
        data-testid="subtitles"
        className="absolute inset-x-[5%] flex flex-col items-center text-center leading-snug font-medium transition-[bottom,top] duration-200"
        style={{
          ...positionCss(style, raised),
          fontSize: css.fontSize,
          color: css.color,
          textShadow: css.textShadow,
          fontFamily: css.fontFamily,
          ["--cue-background" as string]: css.backgroundColor,
        }}
      />
    </div>
  );
}
