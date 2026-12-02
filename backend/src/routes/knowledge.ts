import { Hono } from 'hono'
import { requireAuth, type AuthEnv } from '../auth'
import { getDb, type ChunkDoc, type DocumentDoc } from '../db'
import {
  chunkText,
  embedTexts,
  embeddingsEnabled,
  searchChunks,
} from '../rag'

const knowledge = new Hono<AuthEnv>()
knowledge.use('*', requireAuth)

const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024
const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'csv',
  'json',
  'jsonl',
  'yaml',
  'yml',
  'toml',
  'xml',
  'html',
  'htm',
  'css',
  'js',
  'jsx',
  'ts',
  'tsx',
  'py',
  'rb',
  'go',
  'rs',
  'java',
  'c',
  'h',
  'cpp',
  'hpp',
  'sql',
  'sh',
  'log',
])

function toDocument(row: DocumentDoc, chunkCount: number) {
  return {
    id: row._id,
    name: row.name,
    mime: row.mime,
    size: row.size,
    chunkCount,
    createdAt: row.createdAt,
  }
}

function isTextFile(name: string, mime: string): boolean {
  if (mime.startsWith('text/')) return true
  if (
    mime === 'application/json' ||
    mime === 'application/xml' ||
    mime === 'application/javascript' ||
    mime === 'application/x-yaml'
  ) {
    return true
  }
  const extension = name.split('.').pop()?.toLowerCase() ?? ''
  return TEXT_EXTENSIONS.has(extension)
}

knowledge.get('/documents', async (c) => {
  const userId = c.get('user').id
  const database = getDb()
  const [rows, counts] = await Promise.all([
    database
      .collection<DocumentDoc>('documents')
      .find({ userId })
      .sort({ createdAt: -1 })
      .toArray(),
    database
      .collection<ChunkDoc>('chunks')
      .aggregate<{ _id: string; count: number }>([
        { $match: { userId } },
        { $group: { _id: '$documentId', count: { $sum: 1 } } },
      ])
      .toArray(),
  ])
  const countByDocument = new Map(
    counts.map((entry) => [entry._id, entry.count]),
  )

  return c.json({
    documents: rows.map((row) =>
      toDocument(row, countByDocument.get(row._id) ?? 0),
    ),
    embeddings: embeddingsEnabled(),
  })
})

knowledge.post('/documents', async (c) => {
  const userId = c.get('user').id
  const contentType = c.req.header('content-type') ?? ''
  let name = ''
  let content = ''
  let mime: string | null = null

  if (contentType.includes('multipart/form-data')) {
    const body = await c.req.parseBody()
    const file = body.file
    if (!(file instanceof File)) {
      return c.json({ error: 'A file upload is required' }, 400)
    }
    if (file.size > MAX_DOCUMENT_BYTES) {
      return c.json({ error: 'File is larger than 4 MB' }, 413)
    }
    name = file.name || 'Untitled document'
    mime = file.type || null
    if (!isTextFile(name, file.type)) {
      return c.json(
        {
          error:
            'This file type is not supported yet. Upload text, Markdown, code, CSV, JSON, HTML, or paste text.',
        },
        415,
      )
    }
    content = await file.text()
  } else {
    let body: { name?: string; content?: string }
    try {
      body = (await c.req.json()) as { name?: string; content?: string }
    } catch {
      return c.json({ error: 'Invalid JSON body' }, 400)
    }
    name = body.name?.trim() || 'Pasted note'
    content = body.content ?? ''
    mime = 'text/plain'
    if (new TextEncoder().encode(content).byteLength > MAX_DOCUMENT_BYTES) {
      return c.json({ error: 'Document is larger than 4 MB' }, 413)
    }
  }

  if (!content.trim()) {
    return c.json({ error: 'Document is empty' }, 400)
  }

  const chunks = chunkText(content)
  if (chunks.length === 0) {
    return c.json({ error: 'Document is empty' }, 400)
  }

  const embeddings: Array<number[] | null> = chunks.map(() => null)
  if (embeddingsEnabled()) {
    const batchSize = 16
    for (let start = 0; start < chunks.length; start += batchSize) {
      const batch = chunks.slice(start, start + batchSize)
      const vectors = await embedTexts(batch)
      if (vectors) {
        vectors.forEach((vector, index) => {
          embeddings[start + index] = vector
        })
      }
    }
  }

  const id = crypto.randomUUID()
  const now = Date.now()
  const safeName = Array.from(name)
    .filter((character) => character.charCodeAt(0) >= 32)
    .join('')
    .slice(0, 200)

  const database = getDb()
  await database.collection<DocumentDoc>('documents').insertOne({
    _id: id,
    userId,
    name: safeName,
    mime,
    size: content.length,
    createdAt: now,
  })

  await database.collection<ChunkDoc>('chunks').insertMany(
    chunks.map((chunk, ordinal) => ({
      _id: crypto.randomUUID(),
      userId,
      documentId: id,
      documentName: safeName,
      ordinal,
      content: chunk,
      embedding: embeddings[ordinal] ?? null,
      createdAt: now,
    })),
  )

  const document: DocumentDoc = {
    _id: id,
    userId,
    name: safeName,
    mime,
    size: content.length,
    createdAt: now,
  }
  return c.json(toDocument(document, chunks.length), 201)
})

knowledge.delete('/documents/:id', async (c) => {
  const userId = c.get('user').id
  const documentId = c.req.param('id')
  const database = getDb()
  await Promise.all([
    database.collection<ChunkDoc>('chunks').deleteMany({ userId, documentId }),
    database
      .collection<DocumentDoc>('documents')
      .deleteOne({ _id: documentId, userId }),
  ])
  return c.body(null, 204)
})

knowledge.post('/search', async (c) => {
  let body: { query?: string; limit?: number }
  try {
    body = (await c.req.json()) as { query?: string; limit?: number }
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400)
  }
  const query = body.query?.trim()
  if (!query) return c.json({ chunks: [] })
  const chunks = await searchChunks(
    c.get('user').id,
    query,
    body.limit ?? 5,
  )
  return c.json({
    chunks: chunks.map((chunk) => ({
      ...chunk,
      content: chunk.content.slice(0, 2000),
    })),
  })
})

knowledge.get('/chunks/:id', async (c) => {
  const row = await getDb()
    .collection<ChunkDoc>('chunks')
    .findOne({ _id: c.req.param('id'), userId: c.get('user').id })
  if (!row) return c.json({ error: 'Chunk not found' }, 404)
  return c.json({
    id: row._id,
    documentId: row.documentId,
    documentName: row.documentName,
    content: row.content,
    ordinal: row.ordinal,
  })
})

export { knowledge }
