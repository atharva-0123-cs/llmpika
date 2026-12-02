import { Hono } from 'hono'
import type { UpdateFilter } from 'mongodb'
import { requireAuth, type AuthEnv } from '../auth'
import { getDb, type MessageDoc, type ThreadDoc } from '../db'

const threads = new Hono<AuthEnv>()
threads.use('*', requireAuth)

function toMetadata(row: ThreadDoc) {
  return {
    remoteId: row.remoteId,
    status: row.status,
    ...(row.title ? { title: row.title } : {}),
    ...(row.lastMessageAt
      ? { lastMessageAt: new Date(row.lastMessageAt) }
      : {}),
    ...(row.custom ? { custom: row.custom } : {}),
  }
}

async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T
  } catch {
    return null
  }
}

async function ensureThread(userId: string, remoteId: string): Promise<void> {
  const now = Date.now()
  await getDb().collection<ThreadDoc>('threads').updateOne(
    { userId, remoteId },
    {
      $setOnInsert: {
        _id: crypto.randomUUID(),
        userId,
        remoteId,
        title: null,
        status: 'regular',
        custom: null,
        headId: null,
        createdAt: now,
        updatedAt: now,
        lastMessageAt: null,
      },
    },
    { upsert: true },
  )
}

threads.get('/', async (c) => {
  const rows = await getDb()
    .collection<ThreadDoc>('threads')
    .find({ userId: c.get('user').id })
    .sort({ lastMessageAt: -1, updatedAt: -1 })
    .toArray()
  return c.json({ threads: rows.map(toMetadata) })
})

threads.put('/:id', async (c) => {
  const remoteId = c.req.param('id')
  const userId = c.get('user').id
  const body = await readJson<{ custom?: Record<string, unknown> }>(c.req.raw)
  const now = Date.now()

  const update: UpdateFilter<ThreadDoc> = {
    $set: { updatedAt: now },
    $setOnInsert: {
      _id: crypto.randomUUID(),
      userId,
      remoteId,
      title: null,
      status: 'regular',
      custom: null,
      headId: null,
      createdAt: now,
      lastMessageAt: null,
    },
  }
  if (body?.custom) {
    update.$set = { ...update.$set, custom: body.custom }
  }

  await getDb()
    .collection<ThreadDoc>('threads')
    .updateOne({ userId, remoteId }, update, { upsert: true })
  return c.json({ remoteId })
})

threads.get('/:id', async (c) => {
  const row = await getDb()
    .collection<ThreadDoc>('threads')
    .findOne({ userId: c.get('user').id, remoteId: c.req.param('id') })
  if (!row) return c.json({ error: 'Thread not found' }, 404)
  return c.json(toMetadata(row))
})

threads.patch('/:id', async (c) => {
  const remoteId = c.req.param('id')
  const body = await readJson<{
    title?: string
    custom?: Record<string, unknown> | null
    status?: 'regular' | 'archived'
  }>(c.req.raw)
  if (!body) return c.json({ error: 'Invalid JSON body' }, 400)

  const set: Partial<ThreadDoc> = {}
  if (typeof body.title === 'string') set.title = body.title
  if (body.custom !== undefined) set.custom = body.custom
  if (body.status === 'regular' || body.status === 'archived') {
    set.status = body.status
  }
  if (Object.keys(set).length === 0) {
    return c.json({ error: 'Nothing to update' }, 400)
  }
  set.updatedAt = Date.now()

  const result = await getDb()
    .collection<ThreadDoc>('threads')
    .updateOne({ userId: c.get('user').id, remoteId }, { $set: set })
  if (result.matchedCount === 0) {
    return c.json({ error: 'Thread not found' }, 404)
  }
  return c.body(null, 204)
})

threads.delete('/:id', async (c) => {
  const userId = c.get('user').id
  const remoteId = c.req.param('id')
  const database = getDb()
  await Promise.all([
    database.collection<ThreadDoc>('threads').deleteOne({ userId, remoteId }),
    database.collection<MessageDoc>('messages').deleteMany({ userId, threadId: remoteId }),
  ])
  return c.body(null, 204)
})

threads.get('/:id/messages', async (c) => {
  const userId = c.get('user').id
  const remoteId = c.req.param('id')
  const database = getDb()
  const thread = await database
    .collection<ThreadDoc>('threads')
    .findOne({ userId, remoteId })
  if (!thread) return c.json({ error: 'Thread not found' }, 404)

  const rows = await database
    .collection<MessageDoc>('messages')
    .find({ userId, threadId: remoteId })
    .sort({ createdAt: 1, _id: 1 })
    .toArray()

  return c.json({
    headId: thread.headId,
    messages: rows.map((row) => ({
      parentId: row.parentId,
      message: row.content,
    })),
  })
})

threads.put('/:id/messages/:messageId', async (c) => {
  const userId = c.get('user').id
  const remoteId = c.req.param('id')
  const messageId = c.req.param('messageId')
  const body = await readJson<{
    parentId: string | null
    message: unknown
    head?: boolean
  }>(c.req.raw)
  if (!body?.message) return c.json({ error: 'Message is required' }, 400)

  await ensureThread(userId, remoteId)

  const now = Date.now()
  const database = getDb()
  const update: UpdateFilter<MessageDoc> = {
    $set: {
      parentId: body.parentId ?? null,
      content: body.message,
    },
    $setOnInsert: {
      _id: crypto.randomUUID(),
      userId,
      threadId: remoteId,
      messageId,
      createdAt: now,
    },
  }

  await database
    .collection<MessageDoc>('messages')
    .updateOne(
      { userId, threadId: remoteId, messageId },
      update,
      { upsert: true },
    )

  const threadSet: Partial<ThreadDoc> = { updatedAt: now, lastMessageAt: now }
  if (body.head) threadSet.headId = messageId
  await database
    .collection<ThreadDoc>('threads')
    .updateOne({ userId, remoteId }, { $set: threadSet })

  return c.body(null, 204)
})

threads.delete('/:id/messages', async (c) => {
  const userId = c.get('user').id
  const remoteId = c.req.param('id')
  const body = await readJson<{ ids?: string[] }>(c.req.raw)
  if (!body?.ids || !Array.isArray(body.ids)) {
    return c.json({ error: 'ids array is required' }, 400)
  }

  const ids = body.ids.filter((id): id is string => typeof id === 'string')
  const database = getDb()
  await database
    .collection<MessageDoc>('messages')
    .deleteMany({ userId, threadId: remoteId, messageId: { $in: ids } })

  const head = await database
    .collection<MessageDoc>('messages')
    .find({ userId, threadId: remoteId })
    .sort({ createdAt: -1, _id: -1 })
    .limit(1)
    .toArray()

  await database.collection<ThreadDoc>('threads').updateOne(
    { userId, remoteId },
    {
      $set: {
        headId: head[0]?.messageId ?? null,
        updatedAt: Date.now(),
      },
    },
  )
  return c.body(null, 204)
})

export { threads }
