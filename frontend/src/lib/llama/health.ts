import type { Provider } from '@/lib/settings-store'
import { checkHealth, fetchModels, normalizeBaseUrl } from './models'

export type ConnectionResult = {
  online: boolean
  detail: string
}

export async function checkConnection(options: {
  baseUrl: string
  apiKey?: string
  provider?: Provider
  signal?: AbortSignal
}): Promise<ConnectionResult> {
  const baseUrl = normalizeBaseUrl(options.baseUrl)
  if (!baseUrl) return { online: false, detail: 'No server URL configured' }

  if (options.provider !== 'external') {
    try {
      const health = await checkHealth({ ...options, baseUrl })
      if (health.ok) return { online: true, detail: 'Server online' }
    } catch {
      // health endpoint may be disabled; fall through to models
    }
  }

  try {
    const models = await fetchModels({ ...options, baseUrl })
    return {
      online: true,
      detail: models.length ? `${models.length} model(s) available` : 'Server online',
    }
  } catch (error) {
    return {
      online: false,
      detail: error instanceof Error ? error.message : 'Server unreachable',
    }
  }
}
