import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import Database from 'better-sqlite3'

const databasePath =
  process.env.PIKA_DB_PATH ?? resolve(process.cwd(), 'data', 'pika.db')

if (databasePath !== ':memory:') {
  mkdirSync(dirname(databasePath), { recursive: true })
}

export const db = new Database(databasePath)
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')

db.exec(`
  CREATE TABLE IF NOT EXISTS threads (
    id TEXT PRIMARY KEY,
    title TEXT,
    status TEXT NOT NULL DEFAULT 'regular',
    custom TEXT,
    head_id TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    last_message_at INTEGER
  );

  CREATE TABLE IF NOT EXISTS messages (
    thread_id TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
    id TEXT NOT NULL,
    parent_id TEXT,
    content TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (thread_id, id)
  );

  CREATE INDEX IF NOT EXISTS messages_thread_idx
    ON messages(thread_id, created_at);

  CREATE TABLE IF NOT EXISTS memories (
    id TEXT PRIMARY KEY,
    content TEXT NOT NULL,
    tags TEXT NOT NULL DEFAULT '',
    pinned INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    mime TEXT,
    size INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS chunks (
    id TEXT PRIMARY KEY,
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    document_name TEXT NOT NULL,
    ordinal INTEGER NOT NULL,
    content TEXT NOT NULL,
    embedding TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS chunks_document_idx ON chunks(document_id);

  CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5(
    content,
    chunk_id UNINDEXED,
    document_id UNINDEXED,
    tokenize = 'unicode61'
  );
`)

export type ThreadRow = {
  id: string
  title: string | null
  status: 'regular' | 'archived'
  custom: string | null
  head_id: string | null
  created_at: number
  updated_at: number
  last_message_at: number | null
}

export type MessageRow = {
  thread_id: string
  id: string
  parent_id: string | null
  content: string
  created_at: number
}

export type MemoryRow = {
  id: string
  content: string
  tags: string
  pinned: number
  created_at: number
  updated_at: number
}

export type DocumentRow = {
  id: string
  name: string
  mime: string | null
  size: number
  created_at: number
}

export type ChunkRow = {
  id: string
  document_id: string
  document_name: string
  ordinal: number
  content: string
  embedding: string | null
  created_at: number
}
