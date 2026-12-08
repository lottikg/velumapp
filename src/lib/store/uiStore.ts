import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Language } from "@/lib/i18n/languages";
import { DEFAULT_SUBTITLE_STYLE, type SubtitleStyle } from "@/lib/utils/subtitleStyle";

interface UiState {
  sidebarCollapsed: boolean;
  /** `null` follows the operating system language. */
  language: Language | null;
  libraryView: "grid" | "list";
  volume: number;
  muted: boolean;
  autoSkip: boolean;
  subtitleStyle: SubtitleStyle;
  setSubtitleStyle: (style: SubtitleStyle) => void;
  setAutoSkip: (autoSkip: boolean) => void;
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
      subtitleStyle: DEFAULT_SUBTITLE_STYLE,
      setSubtitleStyle: (subtitleStyle) => set({ subtitleStyle }),
      setAutoSkip: (autoSkip) => set({ autoSkip }),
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
