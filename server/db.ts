import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import Database from 'better-sqlite3'
import type { ThreadStatus } from './types'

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

  DROP TABLE IF EXISTS chunks_fts;
  DROP TABLE IF EXISTS chunks;
  DROP TABLE IF EXISTS documents;
  DROP TABLE IF EXISTS memories;
`)

export type ThreadRow = {
  id: string
  title: string | null
  status: ThreadStatus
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
