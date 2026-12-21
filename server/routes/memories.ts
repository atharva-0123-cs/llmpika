import { Hono } from 'hono'
import { db, type MemoryRow } from '../db'
import { tokenize } from '../rag'
import type {
  Memory,
  MemoryListResponse,
  MemoryUpdateBody,
} from '../types'
import {
  asBoolean,
  asString,
  asStringArray,
  readJsonObject,
} from '../validation'

const memories = new Hono()

function parseTags(raw: string): string[] {
  try {
    const value: unknown = JSON.parse(raw)
    return Array.isArray(value)
      ? value.filter((tag): tag is string => typeof tag === 'string')
      : []
  } catch {
    return []
  }
}

function toMemory(row: MemoryRow): Memory {
  return {
    id: row.id,
    content: row.content,
    tags: parseTags(row.tags),
    pinned: row.pinned === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

memories.get('/', (c) => {
  const rows = db
    .prepare(
      `SELECT * FROM memories
       ORDER BY pinned DESC, updated_at DESC`,
    )
    .all() as MemoryRow[]
  const response: MemoryListResponse = {
    memories: rows.map(toMemory),
  }
  return c.json(response)
})

memories.get('/context', (c) => {
  const query = c.req.query('q')?.trim() ?? ''
  const rawLimit = Number(c.req.query('limit') ?? 8)
  const limit = Math.min(
    Math.max(Number.isFinite(rawLimit) ? rawLimit : 8, 1),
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

  const response: MemoryListResponse = { memories: selected }
  return c.json(response)
})

memories.post('/', async (c) => {
  const body = await readJsonObject(c.req.raw)
  const content = asString(body?.content)?.trim()
  if (!content) return c.json({ error: 'Memory content is required' }, 400)
  if (content.length > 4000) {
    return c.json({ error: 'Memory is too long (max 4000 characters)' }, 400)
  }

  const tags = asStringArray(body?.tags) ?? []
  const pinned = asBoolean(body?.pinned) ?? false
  const id = crypto.randomUUID()
  const now = Date.now()
  db.prepare(
    `INSERT INTO memories (id, content, tags, pinned, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(id, content, JSON.stringify(tags), pinned ? 1 : 0, now, now)

  const row = db
    .prepare('SELECT * FROM memories WHERE id = ?')
    .get(id) as MemoryRow
  return c.json(toMemory(row), 201)
})

memories.patch('/:id', async (c) => {
  const id = c.req.param('id')
  const body = await readJsonObject(c.req.raw)
  if (!body) return c.json({ error: 'Invalid JSON body' }, 400)

  const updates: MemoryUpdateBody = {}
  const sets: string[] = []
  const values: unknown[] = []

  if (body.content !== undefined) {
    const content = asString(body.content)?.trim()
    if (!content) return c.json({ error: 'Memory content cannot be empty' }, 400)
    updates.content = content
  }
  if (body.tags !== undefined) {
    const tags = asStringArray(body.tags)
    if (!tags) return c.json({ error: 'tags must be an array of strings' }, 400)
    updates.tags = tags
  }
  if (body.pinned !== undefined) {
    const pinned = asBoolean(body.pinned)
    if (pinned === undefined) {
      return c.json({ error: 'pinned must be a boolean' }, 400)
    }
    updates.pinned = pinned
  }

  if (updates.content !== undefined) {
    sets.push('content = ?')
    values.push(updates.content)
  }
  if (updates.tags !== undefined) {
    sets.push('tags = ?')
    values.push(JSON.stringify(updates.tags))
  }
  if (updates.pinned !== undefined) {
    sets.push('pinned = ?')
    values.push(updates.pinned ? 1 : 0)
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
