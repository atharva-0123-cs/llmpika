import { db, type ChunkRow } from './db'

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

export type RagChunk = {
  id: string
  documentId: string
  documentName: string
  content: string
  score: number
}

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

function toFtsQuery(query: string): string {
  const tokens = [...new Set(tokenize(query))].slice(0, 24)
  if (tokens.length === 0) return ''
  return tokens.map((token) => `"${token.replace(/"/g, '""')}"`).join(' OR ')
}

export function cosine(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0
  let dot = 0
  let normA = 0
  let normB = 0
  for (let index = 0; index < a.length; index += 1) {
    dot += a[index]! * b[index]!
    normA += a[index]! * a[index]!
    normB += b[index]! * b[index]!
  }
  if (normA === 0 || normB === 0) return 0
  return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

function embeddingBaseUrl(): string | undefined {
  return process.env.PIKA_EMBEDDING_BASE_URL?.trim() || undefined
}

export function embeddingsEnabled(): boolean {
  return Boolean(
    embeddingBaseUrl() &&
      process.env.PIKA_EMBEDDING_MODEL?.trim() &&
      process.env.PIKA_EMBEDDINGS !== 'off',
  )
}

export async function embedTexts(texts: string[]): Promise<number[][] | null> {
  const baseUrl = embeddingBaseUrl()
  const model = process.env.PIKA_EMBEDDING_MODEL?.trim()
  if (!baseUrl || !model || texts.length === 0) return null

  const url = baseUrl.replace(/\/$/, '').endsWith('/embeddings')
    ? baseUrl.replace(/\/$/, '')
    : `${baseUrl.replace(/\/$/, '')}/embeddings`
  const apiKey = process.env.PIKA_EMBEDDING_API_KEY?.trim()

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({ model, input: texts }),
      signal: AbortSignal.timeout(30_000),
    })
    if (!response.ok) {
      console.warn(`[pika] embedding request failed with ${response.status}`)
      return null
    }
    const body = (await response.json()) as {
      data?: Array<{ embedding?: number[] }>
    }
    const vectors = body.data?.map((entry) => entry.embedding)
    if (!vectors || vectors.some((vector) => !Array.isArray(vector))) {
      console.warn('[pika] embedding response did not contain vectors')
      return null
    }
    return vectors as number[][]
  } catch (error) {
    console.warn('[pika] embedding request failed:', error)
    return null
  }
}

function lexicalSearch(query: string, limit: number): RagChunk[] {
  const match = toFtsQuery(query)
  if (!match) return []

  try {
    const rows = db
      .prepare(
        `SELECT c.id, c.document_id, c.document_name, c.content,
                bm25(chunks_fts) AS rank
         FROM chunks_fts
         JOIN chunks c ON c.id = chunks_fts.chunk_id
         WHERE chunks_fts MATCH ?
         ORDER BY rank
         LIMIT ?`,
      )
      .all(match, limit) as Array<
      Pick<ChunkRow, 'id' | 'document_id' | 'document_name' | 'content'> & {
        rank: number
      }
    >

    return rows.map((row) => ({
      id: row.id,
      documentId: row.document_id,
      documentName: row.document_name,
      content: row.content,
      score: -row.rank,
    }))
  } catch (error) {
    console.warn('[pika] lexical search failed:', error)
    return []
  }
}

async function vectorSearch(
  query: string,
  limit: number,
): Promise<RagChunk[]> {
  if (!embeddingsEnabled()) return []
  const queryVectors = await embedTexts([query])
  if (!queryVectors?.[0]) return []

  const rows = db
    .prepare('SELECT * FROM chunks WHERE embedding IS NOT NULL')
    .all() as ChunkRow[]
  if (rows.length === 0) return []

  return rows
    .map((row) => {
      let embedding: number[] = []
      try {
        embedding = JSON.parse(row.embedding ?? '[]') as number[]
      } catch {
        embedding = []
      }
      return {
        id: row.id,
        documentId: row.document_id,
        documentName: row.document_name,
        content: row.content,
        score: cosine(queryVectors[0]!, embedding),
      }
    })
    .filter((chunk) => chunk.score > 0.05)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}

export async function searchChunks(
  query: string,
  limit = 5,
): Promise<RagChunk[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 20)
  const vectorResults = await vectorSearch(query, safeLimit)
  if (vectorResults.length > 0) return vectorResults
  return lexicalSearch(query, safeLimit)
}
