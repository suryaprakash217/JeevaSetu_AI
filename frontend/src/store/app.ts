import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Locale = 'gu' | 'hi' | 'en'

interface OfflineItem {
  id: string
  type: string
  payload: Record<string, unknown>
  createdAt: number
}

interface AppState {
  locale: Locale
  setLocale: (l: Locale) => void
  isOnline: boolean
  setOnline: (v: boolean) => void
  offlineQueue: OfflineItem[]
  enqueue: (item: Omit<OfflineItem, 'id' | 'createdAt'>) => void
  dequeue: (id: string) => void
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      locale: 'gu',
      setLocale: (locale) => set({ locale }),
      isOnline: true,
      setOnline: (isOnline) => set({ isOnline }),
      offlineQueue: [],
      enqueue: (item) =>
        set((s) => ({
          offlineQueue: [
            ...s.offlineQueue,
            { ...item, id: Math.random().toString(36).slice(2), createdAt: Date.now() },
          ],
        })),
      dequeue: (id) =>
        set((s) => ({ offlineQueue: s.offlineQueue.filter((i) => i.id !== id) })),
    }),
    { name: 'jeevasetu-app', partialize: (s) => ({ locale: s.locale, offlineQueue: s.offlineQueue }) },
  ),
)
