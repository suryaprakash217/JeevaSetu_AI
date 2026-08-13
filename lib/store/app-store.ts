import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Locale } from "@/lib/utils/i18n";
import type { SeverityLevel, TriageResult } from "@/lib/risk/severity-levels";

// ─── App Store ────────────────────────────────────────────────────────────────

interface AppState {
  locale: Locale;
  setLocale: (locale: Locale) => void;

  // Triage
  lastTriageResult: (TriageResult & { sessionId: string; symptomsRaw: string; llmProvider?: string }) | null;
  setLastTriageResult: (result: (TriageResult & { sessionId: string; symptomsRaw: string; llmProvider?: string }) | null) => void;

  // Offline queue
  offlineQueue: OfflineItem[];
  addToOfflineQueue: (item: Omit<OfflineItem, "id" | "createdAt">) => void;
  removeFromOfflineQueue: (id: string) => void;
  clearOfflineQueue: () => void;

  // UI
  isOnline: boolean;
  setIsOnline: (online: boolean) => void;
}

export interface OfflineItem {
  id: string;
  type: "triage" | "patient_register" | "inventory_update";
  payload: Record<string, unknown>;
  createdAt: number;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      locale: "gu",
      setLocale: (locale) => set({ locale }),

      lastTriageResult: null,
      setLastTriageResult: (result) => set({ lastTriageResult: result }),

      offlineQueue: [],
      addToOfflineQueue: (item) =>
        set((state) => ({
          offlineQueue: [
            ...state.offlineQueue,
            {
              ...item,
              id: Math.random().toString(36).slice(2),
              createdAt: Date.now(),
            },
          ],
        })),
      removeFromOfflineQueue: (id) =>
        set((state) => ({
          offlineQueue: state.offlineQueue.filter((i) => i.id !== id),
        })),
      clearOfflineQueue: () => set({ offlineQueue: [] }),

      isOnline: true,
      setIsOnline: (isOnline) => set({ isOnline }),
    }),
    {
      name: "jeevasetu-app",
      partialize: (state) => ({
        locale: state.locale,
        offlineQueue: state.offlineQueue,
      }),
    }
  )
);
