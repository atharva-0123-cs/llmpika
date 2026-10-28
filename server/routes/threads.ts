import { Hono } from 'hono'
import { db, type MessageRow, type ThreadRow } from '../db'

const threads = new Hono()

function parseCustom(raw: string | null): Record<string, unknown> | undefined {
  if (!raw) return undefined
  try {
    const value = JSON.parse(raw) as unknown
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : undefined
  } catch {
    return undefined
  }
}

function toMetadata(row: ThreadRow) {
  return {
    remoteId: row.id,
    status: row.status,
    ...(row.title ? { title: row.title } : {}),
    ...(row.last_message_at
      ? { lastMessageAt: new Date(row.last_message_at) }
      : {}),
    ...(parseCustom(row.custom) ? { custom: parseCustom(row.custom) } : {}),
  }
}

async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T
  } catch {
    return null
  }
}

threads.get('/', (c) => {
  const rows = db
    .prepare(
      `SELECT * FROM threads
       ORDER BY COALESCE(last_message_at, updated_at) DESC`,
    )
    .all() as ThreadRow[]
  return c.json({ threads: rows.map(toMetadata) })
})

threads.put('/:id', async (c) => {
  const id = c.req.param('id')
  const body = await readJson<{ custom?: Record<string, unknown> }>(c.req.raw)
  const now = Date.now()
  const existing = db.prepare('SELECT id FROM threads WHERE id = ?').get(id)

  if (!existing) {
    db.prepare(
      `INSERT INTO threads (id, status, custom, created_at, updated_at)
       VALUES (?, 'regular', ?, ?, ?)`,
    ).run(id, body?.custom ? JSON.stringify(body.custom) : null, now, now)
  }

  return c.json({ remoteId: id })
})

threads.get('/:id', (c) => {
  const row = db
    .prepare('SELECT * FROM threads WHERE id = ?')
    .get(c.req.param('id')) as ThreadRow | undefined
  if (!row) return c.json({ error: 'Thread not found' }, 404)
  return c.json(toMetadata(row))
})

threads.patch('/:id', async (c) => {
  const id = c.req.param('id')
  const body = await readJson<{
    title?: string
    custom?: Record<string, unknown> | null
    status?: 'regular' | 'archived'
  }>(c.req.raw)
  if (!body) return c.json({ error: 'Invalid JSON body' }, 400)

  const sets: string[] = []
  const values: unknown[] = []
  if (typeof body.title === 'string') {
    sets.push('title = ?')
    values.push(body.title)
  }
  if (body.custom !== undefined) {
    sets.push('custom = ?')
    values.push(body.custom === null ? null : JSON.stringify(body.custom))
  }
  if (body.status === 'regular' || body.status === 'archived') {
    sets.push('status = ?')
    values.push(body.status)
  }
  if (sets.length === 0) return c.json({ error: 'Nothing to update' }, 400)

  sets.push('updated_at = ?')
  values.push(Date.now(), id)
  const result = db
    .prepare(`UPDATE threads SET ${sets.join(', ')} WHERE id = ?`)
    .run(...values)
  if (result.changes === 0) return c.json({ error: 'Thread not found' }, 404)
  return c.body(null, 204)
})

threads.delete('/:id', (c) => {
  db.prepare('DELETE FROM threads WHERE id = ?').run(c.req.param('id'))
  return c.body(null, 204)
})

threads.get('/:id/messages', (c) => {
  const id = c.req.param('id')
  const thread = db
    .prepare('SELECT head_id FROM threads WHERE id = ?')
    .get(id) as Pick<ThreadRow, 'head_id'> | undefined
  if (!thread) return c.json({ error: 'Thread not found' }, 404)

  const rows = db
    .prepare(
      `SELECT * FROM messages WHERE thread_id = ?
       ORDER BY created_at ASC, rowid ASC`,
    )
    .all(id) as MessageRow[]

  const messages = rows.flatMap((row) => {
    try {
      return [
        {
          parentId: row.parent_id,
          message: JSON.parse(row.content) as unknown,
        },
      ]
    } catch {
      return []
    }
  })

  return c.json({ headId: thread.head_id, messages })
})

threads.put('/:id/messages/:messageId', async (c) => {
  const threadId = c.req.param('id')
  const messageId = c.req.param('messageId')
  const body = await readJson<{
    parentId: string | null
    message: unknown
    head?: boolean
  }>(c.req.raw)
  if (!body?.message) return c.json({ error: 'Message is required' }, 400)

  const now = Date.now()
  const exists = db
    .prepare('SELECT id FROM threads WHERE id = ?')
    .get(threadId)
  if (!exists) {
    db.prepare(
      `INSERT INTO threads (id, status, created_at, updated_at)
       VALUES (?, 'regular', ?, ?)`,
    ).run(threadId, now, now)
  }

  db.prepare(
    `INSERT INTO messages (thread_id, id, parent_id, content, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(thread_id, id) DO UPDATE SET
       parent_id = excluded.parent_id,
       content = excluded.content`,
  ).run(
    threadId,
    messageId,
    body.parentId ?? null,
    JSON.stringify(body.message),
    now,
  )

  if (body.head) {
    db.prepare(
      'UPDATE threads SET head_id = ?, updated_at = ?, last_message_at = ? WHERE id = ?',
    ).run(messageId, now, now, threadId)
  } else {
    db.prepare(
      'UPDATE threads SET updated_at = ?, last_message_at = ? WHERE id = ?',
    ).run(now, now, threadId)
  }

  return c.body(null, 204)
})

threads.delete('/:id/messages', async (c) => {
  const threadId = c.req.param('id')
  const body = await readJson<{ ids?: string[] }>(c.req.raw)
  if (!body?.ids || !Array.isArray(body.ids)) {
    return c.json({ error: 'ids array is required' }, 400)
  }

  const remove = db.prepare(
    'DELETE FROM messages WHERE thread_id = ? AND id = ?',
  )
  const run = db.transaction(() => {
    for (const id of body.ids ?? []) {
      if (typeof id === 'string') remove.run(threadId, id)
    }
    const head = db
      .prepare(
        `SELECT id FROM messages WHERE thread_id = ?
         ORDER BY created_at DESC, rowid DESC LIMIT 1`,
      )
      .get(threadId) as { id: string } | undefined
    db.prepare(
      'UPDATE threads SET head_id = ?, updated_at = ? WHERE id = ?',
    ).run(head?.id ?? null, Date.now(), threadId)
  })
  run()
  return c.body(null, 204)
})

export { threads }
