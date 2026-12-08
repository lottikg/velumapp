import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Language } from "@/lib/i18n/languages";

interface UiState {
  sidebarCollapsed: boolean;
  /** `null` follows the operating system language. */
  language: Language | null;
  libraryView: "grid" | "list";
  toggleSidebar: () => void;
  setLibraryView: (view: "grid" | "list") => void;
  setLanguage: (language: Language) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      language: null,
      libraryView: "grid",
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setLanguage: (language) => set({ language }),
      setLibraryView: (libraryView) => set({ libraryView }),
    }),
    { name: "velum.ui" },
  ),
);
