import { MongoClient, type Db } from 'mongodb'

export type UserDoc = {
  _id: string
  email: string
  passwordHash: string
  createdAt: number
  updatedAt: number
}

export type SessionDoc = {
  _id: string
  userId: string
  createdAt: Date
  expiresAt: Date
  userAgent: string | null
  revokedAt: Date | null
}

export type ThreadDoc = {
  _id: string
  userId: string
  remoteId: string
  title: string | null
  status: 'regular' | 'archived'
  custom: Record<string, unknown> | null
  headId: string | null
  createdAt: number
  updatedAt: number
  lastMessageAt: number | null
}

export type MessageDoc = {
  _id: string
  userId: string
  threadId: string
  messageId: string
  parentId: string | null
  content: unknown
  createdAt: number
}

export type MemoryDoc = {
  _id: string
  userId: string
  content: string
  tags: string[]
  pinned: boolean
  createdAt: number
  updatedAt: number
}

export type DocumentDoc = {
  _id: string
  userId: string
  name: string
  mime: string | null
  size: number
  createdAt: number
}

export type ChunkDoc = {
  _id: string
  userId: string
  documentId: string
  documentName: string
  ordinal: number
  content: string
  embedding: number[] | null
  createdAt: number
}

const mongoUri = process.env.PIKA_MONGO_URI ?? 'mongodb://localhost:27017'
const mongoDbName = process.env.PIKA_MONGO_DB ?? 'pika'

const client = new MongoClient(mongoUri)
let db: Db | null = null

async function ensureIndexes(database: Db): Promise<void> {
  await Promise.all([
    database
      .collection<UserDoc>('users')
      .createIndex({ email: 1 }, { unique: true }),
    database
      .collection<SessionDoc>('sessions')
      .createIndex({ userId: 1, createdAt: -1 }),
    database
      .collection<SessionDoc>('sessions')
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    database.collection<ThreadDoc>('threads').createIndex(
      { userId: 1, remoteId: 1 },
      { unique: true },
    ),
    database
      .collection<ThreadDoc>('threads')
      .createIndex({ userId: 1, lastMessageAt: -1 }),
    database.collection<MessageDoc>('messages').createIndex(
      { userId: 1, threadId: 1, messageId: 1 },
      { unique: true },
    ),
    database
      .collection<MessageDoc>('messages')
      .createIndex({ userId: 1, threadId: 1, createdAt: 1 }),
    database
      .collection<MemoryDoc>('memories')
      .createIndex({ userId: 1, pinned: -1, updatedAt: -1 }),
    database
      .collection<DocumentDoc>('documents')
      .createIndex({ userId: 1, createdAt: -1 }),
    database
      .collection<ChunkDoc>('chunks')
      .createIndex({ userId: 1, documentId: 1 }),
  ])
}

export async function connectDb(): Promise<Db> {
  if (db) return db
  await client.connect()
  const database = client.db(mongoDbName)
  await ensureIndexes(database)
  db = database
  return db
}

export function getDb(): Db {
  if (!db) throw new Error('Database is not connected')
  return db
}

export async function closeDb(): Promise<void> {
  await client.close()
  db = null
}
