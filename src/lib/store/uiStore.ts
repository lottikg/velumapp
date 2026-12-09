import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Language } from "@/lib/i18n/languages";
import { DEFAULT_SUBTITLE_STYLE, type SubtitleStyle } from "@/lib/utils/subtitleStyle";

/** Televisions may time subtitles differently for each way of streaming. */
export type CastKind = "direct" | "converted";

export const MAX_SUBTITLE_OFFSET = 10;

export const REPEAT_MODES = ["off", "all", "one"] as const;
export type RepeatMode = (typeof REPEAT_MODES)[number];

interface UiState {
  musicShuffle: boolean;
  musicRepeat: RepeatMode;
  sidebarCollapsed: boolean;
  /** `null` follows the operating system language. */
  language: Language | null;
  libraryView: "grid" | "list";
  volume: number;
  muted: boolean;
  autoSkip: boolean;
  /** The app does not use the server, only what was downloaded. */
  offlineMode: boolean;
  subtitleStyle: SubtitleStyle;
  setSubtitleStyle: (style: SubtitleStyle) => void;
  /** Seconds added to subtitle times on a television; negative shows earlier. */
  castSubtitleOffset: Record<CastKind, number>;
  setCastSubtitleOffset: (kind: CastKind, seconds: number) => void;
  setAutoSkip: (autoSkip: boolean) => void;
  setOfflineMode: (offlineMode: boolean) => void;
  toggleSidebar: () => void;
  setVolume: (volume: number) => void;
  toggleMuted: () => void;
  setLibraryView: (view: "grid" | "list") => void;
  setLanguage: (language: Language) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      language: null,
      libraryView: "grid",
      volume: 1,
      muted: false,
      autoSkip: true,
      offlineMode: false,
      subtitleStyle: DEFAULT_SUBTITLE_STYLE,
      musicShuffle: false,
      musicRepeat: "off",
      setSubtitleStyle: (subtitleStyle) => set({ subtitleStyle }),
      castSubtitleOffset: { direct: 0, converted: 0 },
      setCastSubtitleOffset: (kind, seconds) =>
        set((s) => ({
          castSubtitleOffset: {
            ...s.castSubtitleOffset,
            [kind]: Math.min(MAX_SUBTITLE_OFFSET, Math.max(-MAX_SUBTITLE_OFFSET, seconds)),
          },
        })),
      setAutoSkip: (autoSkip) => set({ autoSkip }),
      setOfflineMode: (offlineMode) => set({ offlineMode }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setLanguage: (language) => set({ language }),
      setLibraryView: (libraryView) => set({ libraryView }),
      // Changing the volume also unmutes.
      setVolume: (volume) => set({ volume: Math.min(1, Math.max(0, volume)), muted: false }),
      toggleMuted: () => set((s) => ({ muted: !s.muted })),
    }),
    { name: "velum.ui" },
  ),
);
