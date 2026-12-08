import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Language } from "@/lib/i18n/languages";

interface UiState {
  sidebarCollapsed: boolean;
  /** `null` follows the operating system language. */
  language: Language | null;
  toggleSidebar: () => void;
  setLanguage: (language: Language) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      language: null,
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setLanguage: (language) => set({ language }),
    }),
    { name: "velum.ui" },
  ),
);
