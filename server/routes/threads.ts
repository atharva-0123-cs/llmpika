import { Hono } from 'hono'
import { db, type MessageRow, type ThreadRow } from '../db'
import type {
  JsonObject,
  StoredThreadMessage,
  ThreadListResponse,
  ThreadMessagesResponse,
  ThreadMetadata,
} from '../types'
import { asString, isJsonObject, readJsonObject } from '../validation'

const threads = new Hono()

function parseCustom(raw: string | null): JsonObject | undefined {
  if (!raw) return undefined
  try {
    const value: unknown = JSON.parse(raw)
    return isJsonObject(value) ? value : undefined
  } catch {
    return undefined
  }
}

function toMetadata(row: ThreadRow): ThreadMetadata {
  const custom = parseCustom(row.custom)
  return {
    remoteId: row.id,
    status: row.status,
    ...(row.title ? { title: row.title } : {}),
    ...(row.last_message_at
      ? { lastMessageAt: new Date(row.last_message_at).toISOString() }
      : {}),
    ...(custom ? { custom } : {}),
  }
}

threads.get('/', (c) => {
  const rows = db
    .prepare(
      `SELECT * FROM threads
       ORDER BY COALESCE(last_message_at, updated_at) DESC`,
    )
    .all() as ThreadRow[]
  const response: ThreadListResponse = {
    threads: rows.map(toMetadata),
  }
  return c.json(response)
})

threads.put('/:id', async (c) => {
  const id = c.req.param('id')
  const body = await readJsonObject(c.req.raw)
  const now = Date.now()
  const existing = db
    .prepare('SELECT id FROM threads WHERE id = ?')
    .get(id) as Pick<ThreadRow, 'id'> | undefined

  if (!existing) {
    const custom = body && isJsonObject(body.custom) ? body.custom : undefined
    db.prepare(
      `INSERT INTO threads (id, status, custom, created_at, updated_at)
       VALUES (?, 'regular', ?, ?, ?)`,
    ).run(id, custom ? JSON.stringify(custom) : null, now, now)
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
  const body = await readJsonObject(c.req.raw)
  if (!body) return c.json({ error: 'Invalid JSON body' }, 400)

  const sets: string[] = []
  const values: unknown[] = []
  const title = asString(body.title)
  if (title !== undefined) {
    sets.push('title = ?')
    values.push(title)
  }
  if (body.custom !== undefined) {
    if (body.custom !== null && !isJsonObject(body.custom)) {
      return c.json({ error: 'custom must be an object or null' }, 400)
    }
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

  const messages: StoredThreadMessage[] = []
  for (const row of rows) {
    try {
      const parsed: unknown = JSON.parse(row.content)
      if (isJsonObject(parsed)) {
        messages.push({ parentId: row.parent_id, message: parsed })
      }
    } catch {
      continue
    }
  }

  const response: ThreadMessagesResponse = {
    headId: thread.head_id,
    messages,
  }
  return c.json(response)
})

threads.put('/:id/messages/:messageId', async (c) => {
  const threadId = c.req.param('id')
  const messageId = c.req.param('messageId')
  const body = await readJsonObject(c.req.raw)
  if (!body || !isJsonObject(body.message)) {
    return c.json({ error: 'Message is required' }, 400)
  }

  const now = Date.now()
  const exists = db
    .prepare('SELECT id FROM threads WHERE id = ?')
    .get(threadId) as Pick<ThreadRow, 'id'> | undefined
  if (!exists) {
    db.prepare(
      `INSERT INTO threads (id, status, created_at, updated_at)
       VALUES (?, 'regular', ?, ?)`,
    ).run(threadId, now, now)
  }

  const parentId = asString(body.parentId) ?? null
  db.prepare(
    `INSERT INTO messages (thread_id, id, parent_id, content, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(thread_id, id) DO UPDATE SET
       parent_id = excluded.parent_id,
       content = excluded.content`,
  ).run(threadId, messageId, parentId, JSON.stringify(body.message), now)

  if (body.head === true) {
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
  const body = await readJsonObject(c.req.raw)
  if (!body || !Array.isArray(body.ids)) {
    return c.json({ error: 'ids array is required' }, 400)
  }
  const ids = body.ids.filter(
    (id): id is string => typeof id === 'string',
  )

  const remove = db.prepare(
    'DELETE FROM messages WHERE thread_id = ? AND id = ?',
  )
  const run = db.transaction(() => {
    for (const id of ids) {
      remove.run(threadId, id)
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
