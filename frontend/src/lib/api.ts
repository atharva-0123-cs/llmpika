import { clearAuthToken, getAuthToken } from './auth-token'
import { httpStatusMessage } from './http-errors'

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export async function api<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers)
  if (
    init.body &&
    typeof init.body === 'string' &&
    !headers.has('content-type')
  ) {
    headers.set('content-type', 'application/json')
  }
  const token = getAuthToken()
  if (token && !headers.has('authorization')) {
    headers.set('authorization', `Bearer ${token}`)
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, { ...init, headers })
  } catch {
    throw new ApiError(
      'Backend is offline. Start it with pnpm dev:api or run the Docker image.',
      0,
    )
  }

  if (response.status === 401) {
    clearAuthToken()
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('pika:unauthorized'))
    }
  }

  if (!response.ok) {
    let message = httpStatusMessage(response.status)
    try {
      const body = (await response.json()) as { error?: string }
      if (body.error) message = body.error
    } catch {
      // Keep the HTTP status message.
    }
    throw new ApiError(message, response.status)
  }

  if (response.status === 204) return undefined as T
  try {
    return (await response.json()) as T
  } catch {
    throw new ApiError('The backend returned an invalid response.', response.status)
  }
}

export async function apiJson<T>(
  path: string,
  method: string,
  body: unknown,
): Promise<T> {
  return api<T>(path, {
    method,
    body: JSON.stringify(body),
  })
}
