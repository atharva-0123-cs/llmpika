import { create } from 'zustand'
import { api, apiJson } from '@/lib/api'
import { clearAuthToken, getAuthToken, setAuthToken } from '@/lib/auth-token'

export type AuthUser = {
  id: string
  email: string
  createdAt: number
}

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated'

type AuthResponse = {
  token: string
  user: AuthUser
}

type AuthState = {
  user: AuthUser | null
  status: AuthStatus
  error: string | null
  init: () => Promise<void>
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  handleUnauthorized: () => void
  clearError: () => void
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong'
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  status: getAuthToken() ? 'loading' : 'unauthenticated',
  error: null,

  init: async () => {
    if (!getAuthToken()) {
      set({ user: null, status: 'unauthenticated' })
      return
    }
    try {
      const data = await api<{ user: AuthUser }>('/api/auth/me')
      set({ user: data.user, status: 'authenticated', error: null })
    } catch {
      clearAuthToken()
      set({ user: null, status: 'unauthenticated' })
    }
  },

  login: async (email, password) => {
    set({ error: null })
    try {
      const data = await apiJson<AuthResponse>('/api/auth/login', 'POST', {
        email,
        password,
      })
      setAuthToken(data.token)
      set({ user: data.user, status: 'authenticated', error: null })
    } catch (error) {
      set({ user: null, status: 'unauthenticated', error: errorMessage(error) })
    }
  },

  register: async (email, password) => {
    set({ error: null })
    try {
      const data = await apiJson<AuthResponse>('/api/auth/register', 'POST', {
        email,
        password,
      })
      setAuthToken(data.token)
      set({ user: data.user, status: 'authenticated', error: null })
    } catch (error) {
      set({ user: null, status: 'unauthenticated', error: errorMessage(error) })
    }
  },

  logout: async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' })
    } catch {
      // The local session is cleared even if the server is unreachable.
    }
    clearAuthToken()
    set({ user: null, status: 'unauthenticated', error: null })
  },

  handleUnauthorized: () => {
    clearAuthToken()
    set({ user: null, status: 'unauthenticated' })
  },

  clearError: () => set({ error: null }),
}))
