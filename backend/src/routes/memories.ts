import { Hono } from 'hono'
import { requireAuth, type AuthEnv } from '../auth'
import { getDb, type MemoryDoc } from '../db'
import { tokenize } from '../rag'

const memories = new Hono<AuthEnv>()
memories.use('*', requireAuth)

function toMemory(row: MemoryDoc) {
  return {
    id: row._id,
    content: row.content,
    tags: row.tags,
    pinned: row.pinned,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T
  } catch {
    return null
  }
}

memories.get('/', async (c) => {
  const rows = await getDb()
    .collection<MemoryDoc>('memories')
    .find({ userId: c.get('user').id })
    .sort({ pinned: -1, updatedAt: -1 })
    .toArray()
  return c.json({ memories: rows.map(toMemory) })
})

memories.get('/context', async (c) => {
  const query = c.req.query('q')?.trim() ?? ''
  const limit = Math.min(Math.max(Number(c.req.query('limit')) || 8, 1), 20)
  const rows = await getDb()
    .collection<MemoryDoc>('memories')
    .find({ userId: c.get('user').id })
    .sort({ pinned: -1, updatedAt: -1 })
    .toArray()
  const tokens = tokenize(query)
  const now = Date.now()

  const scored = rows.map((row) => {
    const text = `${row.content} ${row.tags.join(' ')}`.toLowerCase()
    const hits = tokens.filter((token) => text.includes(token)).length
    const recency = 1 - Math.min((now - row.updatedAt) / 2.592e9, 1)
    return {
      row,
      score: (row.pinned ? 100 : 0) + hits * 10 + recency,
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

  const now = Date.now()
  const memory: MemoryDoc = {
    _id: crypto.randomUUID(),
    userId: c.get('user').id,
    content,
    tags: (body?.tags ?? []).filter(
      (tag): tag is string => typeof tag === 'string',
    ),
    pinned: Boolean(body?.pinned),
    createdAt: now,
    updatedAt: now,
  }
  await getDb().collection<MemoryDoc>('memories').insertOne(memory)
  return c.json(toMemory(memory), 201)
})

memories.patch('/:id', async (c) => {
  const id = c.req.param('id')
  const body = await readJson<{
    content?: string
    tags?: string[]
    pinned?: boolean
  }>(c.req.raw)
  if (!body) return c.json({ error: 'Invalid JSON body' }, 400)

  const set: Partial<MemoryDoc> = {}
  if (typeof body.content === 'string') {
    const content = body.content.trim()
    if (!content) return c.json({ error: 'Memory content cannot be empty' }, 400)
    set.content = content
  }
  if (Array.isArray(body.tags)) {
    set.tags = body.tags.filter(
      (tag): tag is string => typeof tag === 'string',
    )
  }
  if (typeof body.pinned === 'boolean') set.pinned = body.pinned
  if (Object.keys(set).length === 0) {
    return c.json({ error: 'Nothing to update' }, 400)
  }
  set.updatedAt = Date.now()

  const database = getDb()
  const result = await database
    .collection<MemoryDoc>('memories')
    .updateOne({ _id: id, userId: c.get('user').id }, { $set: set })
  if (result.matchedCount === 0) {
    return c.json({ error: 'Memory not found' }, 404)
  }

  const row = await database
    .collection<MemoryDoc>('memories')
    .findOne({ _id: id, userId: c.get('user').id })
  if (!row) return c.json({ error: 'Memory not found' }, 404)
  return c.json(toMemory(row))
})

memories.delete('/:id', async (c) => {
  await getDb()
    .collection<MemoryDoc>('memories')
    .deleteOne({ _id: c.req.param('id'), userId: c.get('user').id })
  return c.body(null, 204)
})

export { memories }
