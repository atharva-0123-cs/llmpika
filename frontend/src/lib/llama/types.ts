export type LlamaCapability = 'completion' | 'vision' | 'audio' | 'embedding' | (string & {})

export type LlamaModel = {
  id: string
  name: string
  capabilities: string[]
  contextWindow?: number
  sizeBytes?: number
  description?: string
  raw: unknown
}

export type LlamaUsage = {
  prompt_tokens?: number
  completion_tokens?: number
  total_tokens?: number
  prompt_tokens_details?: { cached_tokens?: number }
}

export type LlamaTimings = {
  predicted_n?: number
  predicted_ms?: number
  predicted_per_second?: number
  prompt_n?: number
  prompt_ms?: number
  prompt_per_second?: number
  cache_n?: number
}

export type LlamaStats = {
  usage?: LlamaUsage
  timings?: LlamaTimings
  finishReason?: string | null
  startedAt: number
  firstTokenAt?: number
  completedAt: number
}

export type OpenAIContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }

export type OpenAIMessage = {
  role: 'system' | 'user' | 'assistant'
  content: string | OpenAIContentPart[]
}
