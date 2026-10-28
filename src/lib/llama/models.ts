import type { LlamaModel } from './types'
import { networkErrorMessage, responseHttpError } from '../http-errors'

export const DEFAULT_BASE_URL = (
  import.meta.env.VITE_LLAMA_BASE_URL || 'http://10.165.167.210:8080/v1'
).replace(/\/+$/, '')

export function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '')
}

export function normalizeApiKey(value?: string): string {
  if (!value) return ''
  const cleaned = value
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/[\u2018\u2019\u201a\u201b\u201c\u201d\u201e\u201f\u2032\u2033\u00ab\u00bb]/g, '')
    .replace(/[\r\n\t]/g, '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim()
  if (!/^[\x20-\x7e]*$/.test(cleaned)) {
    throw new Error(
      'The API key contains unsupported characters. Re-enter or paste the key again.',
    )
  }
  return cleaned
}

export function requestHeaders(apiKey?: string): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  const key = normalizeApiKey(apiKey)
  if (key) {
    headers.Authorization = `Bearer ${key}`
  }
  return headers
}

type RawModel = {
  id?: string
  name?: string
  model?: string
  capabilities?: string[]
  meta?: {
    n_ctx?: number
    n_ctx_train?: number
    size?: number
    n_params?: number
  }
}

type RawModelsResponse = {
  data?: RawModel[]
  models?: RawModel[]
}

export function normalizeModel(raw: RawModel): LlamaModel | null {
  const id = raw.id ?? raw.name ?? raw.model
  if (!id) return null
  const name = raw.name ?? raw.model ?? id
  return {
    id,
    name,
    capabilities: raw.capabilities ?? [],
    contextWindow: raw.meta?.n_ctx ?? raw.meta?.n_ctx_train,
    sizeBytes: raw.meta?.size,
    raw,
  }
}

export async function fetchModels(options: {
  baseUrl: string
  apiKey?: string
  signal?: AbortSignal
}): Promise<LlamaModel[]> {
  const baseUrl = normalizeBaseUrl(options.baseUrl)
  let response: Response
  try {
    response = await fetch(`${baseUrl}/models`, {
      headers: requestHeaders(options.apiKey),
      signal: options.signal,
    })
  } catch (error) {
    throw new Error(networkErrorMessage(baseUrl, error))
  }
  if (!response.ok) {
    throw new Error(await responseHttpError(response))
  }
  let body: RawModelsResponse
  try {
    body = (await response.json()) as RawModelsResponse
  } catch {
    throw new Error('The model server returned an invalid model list.')
  }
  const native = body.models ?? []
  const rawModels =
    body.data?.map((entry) => {
      const id = entry.id ?? entry.name ?? entry.model
      const extra = native.find(
        (candidate) =>
          (candidate.id ?? candidate.name ?? candidate.model) === id,
      )
      return {
        ...entry,
        capabilities: entry.capabilities ?? extra?.capabilities,
        meta: entry.meta ?? extra?.meta,
      }
    }) ??
    native

  return rawModels
    .map(normalizeModel)
    .filter((model): model is LlamaModel => model !== null)
}

export async function checkHealth(options: {
  baseUrl: string
  apiKey?: string
  signal?: AbortSignal
}): Promise<{ ok: boolean; status?: string }> {
  const baseUrl = normalizeBaseUrl(options.baseUrl)
  const root = baseUrl.endsWith('/v1') ? baseUrl.slice(0, -3) : baseUrl
  const response = await fetch(`${root}/health`, {
    headers: requestHeaders(options.apiKey),
    signal: options.signal,
  })
  if (!response.ok) return { ok: false }
  const body = (await response.json().catch(() => null)) as { status?: string } | null
  return { ok: body?.status === 'ok' || body?.status === undefined, status: body?.status }
}

export function supportsVision(model?: LlamaModel): boolean {
  return model?.capabilities.includes('vision') ?? false
}

export function modelLabel(model?: LlamaModel): string {
  if (!model) return 'No model'
  return model.id.split('/').pop() ?? model.id
}

export function formatContextWindow(tokens?: number): string | null {
  if (!tokens) return null
  if (tokens >= 1024) return `${Math.round(tokens / 1024)}K context`
  return `${tokens} context`
}
