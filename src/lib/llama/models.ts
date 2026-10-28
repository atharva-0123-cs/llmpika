import type { LlamaModel } from './types'

export const DEFAULT_BASE_URL = (
  import.meta.env.VITE_LLAMA_BASE_URL || 'http://10.165.167.210:8080/v1'
).replace(/\/+$/, '')

export function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '')
}

export function requestHeaders(apiKey?: string): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (apiKey?.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`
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
  const response = await fetch(`${baseUrl}/models`, {
    headers: requestHeaders(options.apiKey),
    signal: options.signal,
  })
  if (!response.ok) {
    throw new Error(`Model request failed (${response.status} ${response.statusText})`)
  }
  const body = (await response.json()) as RawModelsResponse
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
