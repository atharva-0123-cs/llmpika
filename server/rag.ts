import { embedMany } from 'ai'
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import type { RagChunk } from './types'
import { searchChunkVectors } from './vector-index'

export type { RagChunk } from './types'

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'for',
  'from',
  'has',
  'have',
  'how',
  'i',
  'in',
  'is',
  'it',
  'its',
  'of',
  'on',
  'or',
  'that',
  'the',
  'this',
  'to',
  'was',
  'were',
  'what',
  'when',
  'where',
  'which',
  'who',
  'why',
  'with',
  'you',
  'your',
])

export function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/g)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token))
}

export function chunkText(
  value: string,
  options: { maxChars?: number; overlap?: number } = {},
): string[] {
  const maxChars = options.maxChars ?? 1600
  const overlap = options.overlap ?? 200
  const normalized = value.replace(/\r\n/g, '\n').trim()
  if (!normalized) return []

  const paragraphs = normalized.split(/\n{2,}/g)
  const chunks: string[] = []
  let current = ''

  const push = () => {
    const trimmed = current.trim()
    if (trimmed) chunks.push(trimmed)
    current = ''
  }

  for (const paragraph of paragraphs) {
    const next = current ? `${current}\n\n${paragraph}` : paragraph
    if (next.length <= maxChars) {
      current = next
      continue
    }

    if (current) push()

    if (paragraph.length <= maxChars) {
      current = paragraph
      continue
    }

    let start = 0
    while (start < paragraph.length) {
      const end = Math.min(start + maxChars, paragraph.length)
      chunks.push(paragraph.slice(start, end).trim())
      if (end === paragraph.length) break
      start = Math.max(end - overlap, start + 1)
    }
    current = ''
  }

  push()
  return chunks
}

function embeddingBaseUrl(): string | undefined {
  return process.env.PIKA_EMBEDDING_BASE_URL?.trim() || undefined
}

function normalizeEmbeddingBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '').replace(/\/embeddings$/i, '')
}

export function embeddingsEnabled(): boolean {
  return Boolean(
    embeddingBaseUrl() &&
      process.env.PIKA_EMBEDDING_MODEL?.trim() &&
      process.env.PIKA_EMBEDDINGS !== 'off',
  )
}

export async function embedTexts(texts: string[]): Promise<number[][] | null> {
  const rawBaseUrl = embeddingBaseUrl()
  const model = process.env.PIKA_EMBEDDING_MODEL?.trim()
  if (!rawBaseUrl || !model || texts.length === 0) return null
  const baseUrl = normalizeEmbeddingBaseUrl(rawBaseUrl)
  if (!baseUrl) return null
  const apiKey = process.env.PIKA_EMBEDDING_API_KEY?.trim() || undefined

  try {
    const provider = createOpenAICompatible({
      name: 'pika-embedding',
      baseURL: baseUrl,
      apiKey,
    })
    const { embeddings } = await embedMany({
      model: provider.embeddingModel(model),
      values: texts,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(30_000),
    })
    return embeddings
  } catch (error) {
    console.warn('[pika] embedding request failed:', error)
    return null
  }
}

async function vectorSearch(
  query: string,
  limit: number,
): Promise<RagChunk[]> {
  if (!embeddingsEnabled()) return []
  const queryVectors = await embedTexts([query])
  const queryVector = queryVectors?.[0]
  if (!queryVector) return []

  return searchChunkVectors(queryVector, limit).filter(
    (chunk) => chunk.score > 0.05,
  )
}

export async function searchChunks(
  query: string,
  limit = 5,
): Promise<RagChunk[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 20)
  return vectorSearch(query, safeLimit)
}
