import { Hono } from 'hono'
import { db, type ChunkRow, type DocumentRow } from '../db'
import {
  chunkText,
  embedTexts,
  embeddingsEnabled,
  searchChunks,
} from '../rag'

const knowledge = new Hono()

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

function toDocument(row: DocumentRow & { chunk_count?: number }) {
  return {
    id: row.id,
    name: row.name,
    mime: row.mime,
    size: row.size,
    chunkCount: row.chunk_count ?? 0,
    createdAt: row.created_at,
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

knowledge.get('/documents', (c) => {
  const rows = db
    .prepare(
      `SELECT d.*, COUNT(c.id) AS chunk_count
       FROM documents d
       LEFT JOIN chunks c ON c.document_id = d.id
       GROUP BY d.id
       ORDER BY d.created_at DESC`,
    )
    .all() as Array<DocumentRow & { chunk_count: number }>
  return c.json({
    documents: rows.map(toDocument),
    embeddings: embeddingsEnabled(),
  })
})

knowledge.post('/documents', async (c) => {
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

  const insert = db.transaction(() => {
    db.prepare(
      `INSERT INTO documents (id, name, mime, size, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(id, safeName, mime, content.length, now)

    const insertChunk = db.prepare(
      `INSERT INTO chunks
        (id, document_id, document_name, ordinal, content, embedding, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    const insertFts = db.prepare(
      `INSERT INTO chunks_fts (content, chunk_id, document_id)
       VALUES (?, ?, ?)`,
    )

    chunks.forEach((chunk, ordinal) => {
      const chunkId = crypto.randomUUID()
      insertChunk.run(
        chunkId,
        id,
        safeName,
        ordinal,
        chunk,
        embeddings[ordinal] ? JSON.stringify(embeddings[ordinal]) : null,
        now,
      )
      insertFts.run(chunk, chunkId, id)
    })
  })
  insert()

  const row = db
    .prepare('SELECT * FROM documents WHERE id = ?')
    .get(id) as DocumentRow
  return c.json(
    toDocument({ ...row, chunk_count: chunks.length }),
    201,
  )
})

knowledge.delete('/documents/:id', (c) => {
  const id = c.req.param('id')
  const remove = db.transaction(() => {
    db.prepare('DELETE FROM chunks_fts WHERE document_id = ?').run(id)
    db.prepare('DELETE FROM documents WHERE id = ?').run(id)
  })
  remove()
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
  const chunks = await searchChunks(query, body.limit ?? 5)
  return c.json({
    chunks: chunks.map((chunk) => ({
      ...chunk,
      content: chunk.content.slice(0, 2000),
    })),
  })
})

knowledge.get('/chunks/:id', (c) => {
  const row = db
    .prepare('SELECT * FROM chunks WHERE id = ?')
    .get(c.req.param('id')) as ChunkRow | undefined
  if (!row) return c.json({ error: 'Chunk not found' }, 404)
  return c.json({
    id: row.id,
    documentId: row.document_id,
    documentName: row.document_name,
    content: row.content,
    ordinal: row.ordinal,
  })
})

export { knowledge }
