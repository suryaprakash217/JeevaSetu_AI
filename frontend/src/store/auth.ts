import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type UserRole = 'patient' | 'asha_worker' | 'phc_staff' | 'administrator'

export interface AuthUser {
  id: string
  email: string
  name: string
  role: UserRole
  language_pref: string
}

interface AuthState {
  user: AuthUser | null
  token: string | null
  refreshToken: string | null
  setAuth: (user: AuthUser, token: string, refreshToken: string) => void
  logout: () => void
  setLanguage: (lang: string) => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      refreshToken: null,
      setAuth: (user, token, refreshToken) => set({ user, token, refreshToken }),
      logout: () => set({ user: null, token: null, refreshToken: null }),
      setLanguage: (lang) =>
        set((state) => ({
          user: state.user ? { ...state.user, language_pref: lang } : null,
        })),
    }),
    { name: 'jeevasetu-auth' },
  ),
)
