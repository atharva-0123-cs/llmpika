import { Hono } from 'hono'
import { db, type MemoryRow } from '../db'
import { tokenize } from '../rag'

const memories = new Hono()

function parseTags(raw: string): string[] {
  try {
    const value = JSON.parse(raw) as unknown
    return Array.isArray(value)
      ? value.filter((tag): tag is string => typeof tag === 'string')
      : []
  } catch {
    return []
  }
}

function toMemory(row: MemoryRow) {
  return {
    id: row.id,
    content: row.content,
    tags: parseTags(row.tags),
    pinned: row.pinned === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T
  } catch {
    return null
  }
}

memories.get('/', (c) => {
  const rows = db
    .prepare(
      `SELECT * FROM memories
       ORDER BY pinned DESC, updated_at DESC`,
    )
    .all() as MemoryRow[]
  return c.json({ memories: rows.map(toMemory) })
})

memories.get('/context', (c) => {
  const query = c.req.query('q')?.trim() ?? ''
  const limit = Math.min(
    Math.max(Number(c.req.query('limit')) || 8, 1),
    20,
  )
  const rows = db
    .prepare(
      `SELECT * FROM memories
       ORDER BY pinned DESC, updated_at DESC`,
    )
    .all() as MemoryRow[]
  const tokens = tokenize(query)
  const now = Date.now()

  const scored = rows.map((row) => {
    const text = `${row.content} ${parseTags(row.tags).join(' ')}`.toLowerCase()
    const hits = tokens.filter((token) => text.includes(token)).length
    const recency = 1 - Math.min((now - row.updated_at) / 2.592e9, 1)
    return {
      row,
      score: (row.pinned === 1 ? 100 : 0) + hits * 10 + recency,
    }
  })

  const relevant = tokens.length > 0
    ? scored.filter((entry) => entry.score >= 10)
    : scored
  const selected = (relevant.length > 0 ? relevant : scored)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => toMemory(entry.row))

  return c.json({ memories: selected })
})

memories.post('/', async (c) => {
  const body = await readJson<{
    content?: string
    tags?: string[]
    pinned?: boolean
  }>(c.req.raw)
  const content = body?.content?.trim()
  if (!content) return c.json({ error: 'Memory content is required' }, 400)
  if (content.length > 4000) {
    return c.json({ error: 'Memory is too long (max 4000 characters)' }, 400)
  }

  const id = crypto.randomUUID()
  const now = Date.now()
  db.prepare(
    `INSERT INTO memories (id, content, tags, pinned, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    content,
    JSON.stringify(body?.tags ?? []),
    body?.pinned ? 1 : 0,
    now,
    now,
  )

  const row = db
    .prepare('SELECT * FROM memories WHERE id = ?')
    .get(id) as MemoryRow
  return c.json(toMemory(row), 201)
})

memories.patch('/:id', async (c) => {
  const id = c.req.param('id')
  const body = await readJson<{
    content?: string
    tags?: string[]
    pinned?: boolean
  }>(c.req.raw)
  if (!body) return c.json({ error: 'Invalid JSON body' }, 400)

  const sets: string[] = []
  const values: unknown[] = []
  if (typeof body.content === 'string') {
    const content = body.content.trim()
    if (!content) return c.json({ error: 'Memory content cannot be empty' }, 400)
    sets.push('content = ?')
    values.push(content)
  }
  if (Array.isArray(body.tags)) {
    sets.push('tags = ?')
    values.push(JSON.stringify(body.tags))
  }
  if (typeof body.pinned === 'boolean') {
    sets.push('pinned = ?')
    values.push(body.pinned ? 1 : 0)
  }
  if (sets.length === 0) return c.json({ error: 'Nothing to update' }, 400)

  sets.push('updated_at = ?')
  values.push(Date.now(), id)
  const result = db
    .prepare(`UPDATE memories SET ${sets.join(', ')} WHERE id = ?`)
    .run(...values)
  if (result.changes === 0) return c.json({ error: 'Memory not found' }, 404)

  const row = db
    .prepare('SELECT * FROM memories WHERE id = ?')
    .get(id) as MemoryRow
  return c.json(toMemory(row))
})

memories.delete('/:id', (c) => {
  db.prepare('DELETE FROM memories WHERE id = ?').run(c.req.param('id'))
  return c.body(null, 204)
})

export { memories }
