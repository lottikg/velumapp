import type { CSSProperties } from "react";

export const SUBTITLE_OPTIONS = {
  size: ["small", "medium", "large", "huge"],
  color: ["white", "yellow", "cyan", "gray"],
  background: ["none", "translucent", "solid"],
  edge: ["outline", "shadow", "none"],
  font: ["sans", "serif", "mono"],
  position: ["bottom", "raised", "top"],
} as const;

type Options = typeof SUBTITLE_OPTIONS;
export type SubtitleStyle = { [K in keyof Options]: Options[K][number] };

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyle = {
  size: "medium",
  color: "white",
  background: "none",
  edge: "outline",
  font: "sans",
  position: "bottom",
};

/** Text height as a percentage of the player's height. */
const SIZES = { small: 3.4, medium: 4.4, large: 5.6, huge: 7 };
const COLORS = { white: "#ffffff", yellow: "#ffe34d", cyan: "#6ee7f9", gray: "#c9c9d1" };
const BACKGROUNDS = { none: "transparent", translucent: "rgb(0 0 0 / 0.55)", solid: "#000000" };
const FONTS = {
  sans: "var(--font-sans)",
  serif: "Georgia, 'Times New Roman', serif",
  mono: "Consolas, 'Liberation Mono', monospace",
};
const EDGES = {
  none: "none",
  shadow: "0.06em 0.08em 0.12em rgb(0 0 0 / 0.95)",
  // Eight offsets draw a solid contour in every webview.
  outline: [-1, 0, 1]
    .flatMap((x) => [-1, 0, 1].map((y) => [x, y]))
    .filter(([x, y]) => x || y)
    .map(([x, y]) => `${x * 0.06}em ${y * 0.06}em 0 #000`)
    .join(", "),
};

/** Fills in anything missing or no longer valid in a saved style. */
export function resolveStyle(saved: Partial<SubtitleStyle> | undefined): SubtitleStyle {
  const style = { ...DEFAULT_SUBTITLE_STYLE };
  for (const key of Object.keys(SUBTITLE_OPTIONS) as (keyof SubtitleStyle)[]) {
    const value = saved?.[key];
    if (value && (SUBTITLE_OPTIONS[key] as readonly string[]).includes(value)) {
      Object.assign(style, { [key]: value });
    }
  }
  return style;
}

/** `unit` is the length matching 1% of the player's height. */
export function textCss(style: SubtitleStyle, unit = "1cqh"): CSSProperties {
  return {
    fontSize: `calc(${SIZES[style.size]} * ${unit})`,
    color: COLORS[style.color],
    backgroundColor: BACKGROUNDS[style.background],
    textShadow: EDGES[style.edge],
    fontFamily: FONTS[style.font],
  };
}

/** Where the block sits. Bottom positions move above the visible controls. */
export function positionCss(style: SubtitleStyle, controlsVisible: boolean): CSSProperties {
  if (style.position === "top") return { top: controlsVisible ? "4.5rem" : "5%" };
  const base = style.position === "raised" ? "18%" : "5%";
  return { bottom: controlsVisible ? `max(${base}, 6.5rem)` : base };
}
