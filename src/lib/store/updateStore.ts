import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { toAppError, type AppError } from "@/lib/utils/errors";

interface UpdateState {
  /** Newer version found, if any. */
  version: string | null;
  checking: boolean;
  /** A check finished and found nothing. */
  upToDate: boolean;
  /** Downloaded percentage while installing. */
  progress: number | null;
  /** The notice was closed for this run. */
  dismissed: boolean;
  error: AppError | null;
  /** `quiet` hides failures, for the check made on startup. */
  check: (quiet?: boolean) => Promise<void>;
  install: () => Promise<void>;
  dismiss: () => void;
}

export const useUpdateStore = create<UpdateState>()((set, get) => ({
  version: null,
  checking: false,
  upToDate: false,
  progress: null,
  dismissed: false,
  error: null,

  check: async (quiet = false) => {
    if (get().checking || get().progress !== null) return;
    set({ checking: true, upToDate: false, error: null });
    try {
      const found = await invoke<{ version: string } | null>("check_update");
      set({ checking: false, version: found?.version ?? null, upToDate: !found && !quiet });
    } catch (error) {
      set({ checking: false, error: quiet ? null : toAppError(error) });
    }
  },

  install: async () => {
    if (get().progress !== null) return;
    set({ progress: 0, error: null });
    try {
      await invoke("install_update");
    } catch (error) {
      set({ progress: null, error: toAppError(error) });
    }
  },

  dismiss: () => set({ dismissed: true }),
}));
