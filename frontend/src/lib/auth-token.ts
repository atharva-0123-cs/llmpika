const TOKEN_KEY = 'pika-auth-token'

function storage(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function getAuthToken(): string | null {
  try {
    return storage()?.getItem(TOKEN_KEY) ?? null
  } catch {
    return null
  }
}

export function setAuthToken(token: string): void {
  try {
    storage()?.setItem(TOKEN_KEY, token)
  } catch {
    // Ignore storage failures (private mode, quota, etc).
  }
}

export function clearAuthToken(): void {
  try {
    storage()?.removeItem(TOKEN_KEY)
  } catch {
    // Ignore storage failures.
  }
}
