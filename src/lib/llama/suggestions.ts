import { getConnectionConfig, useSettingsStore } from '@/lib/settings-store'
import { normalizeBaseUrl, requestHeaders } from './models'

export type PromptSuggestion = {
  title: string
  prompt: string
}

export const FALLBACK_SUGGESTIONS: PromptSuggestion[] = [
  {
    title: 'Explain something',
    prompt: 'Explain how llama.cpp runs a language model on a local machine.',
  },
  {
    title: 'Write code',
    prompt: 'Write a TypeScript function that parses a server-sent events stream.',
  },
  {
    title: 'Summarize',
    prompt: 'Summarize the key differences between local and hosted language models.',
  },
  {
    title: 'Brainstorm',
    prompt: 'Give me five useful features for a local LLM chat interface.',
  },
]

type ChatResponse = {
  choices?: Array<{ message?: { content?: string } }>
}

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return ''
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength)
}

function extractArray(raw: string): unknown[] {
  const start = raw.indexOf('[')
  const end = raw.lastIndexOf(']')
  if (start === -1 || end <= start) return []
  try {
    const parsed: unknown = JSON.parse(raw.slice(start, end + 1))
    if (Array.isArray(parsed)) return parsed
  } catch {
    return []
  }
  return []
}

export function parseSuggestions(
  raw: string,
  count = 4,
): PromptSuggestion[] {
  const items = extractArray(raw)
  const suggestions: PromptSuggestion[] = []
  const seen = new Set<string>()

  for (const item of items) {
    if (typeof item !== 'object' || item === null) continue
    const record = item as Record<string, unknown>
    const title = cleanText(record.title, 40)
    const prompt = cleanText(record.prompt, 180)
    if (!title || !prompt) continue

    const key = prompt.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    suggestions.push({ title, prompt })
    if (suggestions.length >= count) break
  }

  return suggestions
}

export async function generatePromptSuggestions(
  count: number,
  signal?: AbortSignal,
  avoid: string[] = [],
): Promise<PromptSuggestion[]> {
  const settings = useSettingsStore.getState()
  if (!settings.model) return []

  const { baseUrl: rawBaseUrl, apiKey } = getConnectionConfig(settings)
  const baseUrl = normalizeBaseUrl(rawBaseUrl)
  if (!baseUrl) return []

  const isLocal = settings.provider === 'local'
  const seed = `${Date.now()}-${Math.random().toString(36).slice(2)}`
  const avoidLine = avoid.length
    ? `\nDo not reuse these earlier suggestions: ${avoid.join(' | ')}`
    : ''

  const body = {
    model: settings.model,
    messages: [
      {
        role: 'system',
        content: [
          'You generate starter prompts for an LLM chat app.',
          `Return only a JSON array of exactly ${count} objects.`,
          'Each object must have "title" (2-4 words) and "prompt" (a complete, specific user request, max 140 characters).',
          'Vary the topic and intent. Never include markdown or commentary.',
        ].join(' '),
      },
      {
        role: 'user',
        content: `Create ${count} fresh, useful suggestions. Make them different from typical examples. Random seed: ${seed}.${avoidLine}`,
      },
    ],
    temperature: 1,
    max_tokens: 500,
    stream: false,
    ...(isLocal
      ? { chat_template_kwargs: { enable_thinking: false } }
      : {}),
  }

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: requestHeaders(apiKey),
      body: JSON.stringify(body),
      signal,
    })
    if (!response.ok) return []

    const data = (await response.json()) as ChatResponse
    const content = data.choices?.[0]?.message?.content
    if (!content) return []
    return parseSuggestions(content, count)
  } catch {
    return []
  }
}
