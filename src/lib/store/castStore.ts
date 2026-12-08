import { create } from "zustand";
import type { CastStatus } from "@/lib/cast/commands";

interface CastStore {
  status: CastStatus | null;
  setStatus: (status: CastStatus | null) => void;
}

export const useCastStore = create<CastStore>()((set) => ({
  status: null,
  setStatus: (status) => set({ status }),
}));
