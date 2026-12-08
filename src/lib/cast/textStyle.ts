/** The user's subtitle appearance, as the Cast protocol describes it. */
import type { SubtitleStyle } from "@/lib/utils/subtitleStyle";

export interface TextTrackStyle {
  fontScale: number;
  foregroundColor: string;
  backgroundColor: string;
  edgeType: "NONE" | "OUTLINE" | "DROP_SHADOW";
  edgeColor: string;
  fontGenericFamily: "SANS_SERIF" | "SERIF" | "MONOSPACED_SANS_SERIF";
}

// Colors are #RRGGBBAA.
const SCALES = { small: 0.8, medium: 1, large: 1.3, huge: 1.6 };
const COLORS = { white: "#FFFFFFFF", yellow: "#FFE34DFF", cyan: "#6EE7F9FF", gray: "#C9C9D1FF" };
const BACKGROUNDS = { none: "#00000000", translucent: "#0000008C", solid: "#000000FF" };
const EDGES = { none: "NONE", outline: "OUTLINE", shadow: "DROP_SHADOW" } as const;
const FONTS = { sans: "SANS_SERIF", serif: "SERIF", mono: "MONOSPACED_SANS_SERIF" } as const;

/** Position has no equivalent: the television decides it. */
export const textTrackStyle = (style: SubtitleStyle): TextTrackStyle => ({
  fontScale: SCALES[style.size],
  foregroundColor: COLORS[style.color],
  backgroundColor: BACKGROUNDS[style.background],
  edgeType: EDGES[style.edge],
  edgeColor: "#000000FF",
  fontGenericFamily: FONTS[style.font],
});
