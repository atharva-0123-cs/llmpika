export type JsonPrimitive = string | number | boolean | null

export type JsonValue = JsonPrimitive | JsonValue[] | JsonObject

export type JsonObject = { [key: string]: JsonValue }

export type ThreadStatus = 'regular' | 'archived'

export type ThreadMetadata = {
  remoteId: string
  status: ThreadStatus
  title?: string
  lastMessageAt?: string
  custom?: JsonObject
}

export type ThreadListResponse = {
  threads: ThreadMetadata[]
}

export type StoredThreadMessage = {
  parentId: string | null
  message: JsonObject
}

export type ThreadMessagesResponse = {
  headId: string | null
  messages: StoredThreadMessage[]
}

export type Memory = {
  id: string
  content: string
  tags: string[]
  pinned: boolean
  createdAt: number
  updatedAt: number
}

export type MemoryListResponse = {
  memories: Memory[]
}

export type MemoryCreateBody = {
  content: string
  tags: string[]
  pinned: boolean
}

export type MemoryUpdateBody = {
  content?: string
  tags?: string[]
  pinned?: boolean
}

export type KnowledgeDocument = {
  id: string
  name: string
  mime: string | null
  size: number
  chunkCount: number
  createdAt: number
}

export type KnowledgeDocumentListResponse = {
  documents: KnowledgeDocument[]
  embeddings: boolean
}

export type RagChunk = {
  id: string
  documentId: string
  documentName: string
  content: string
  score: number
}

export type KnowledgeSearchBody = {
  query?: string
  limit?: number
}

export type KnowledgeSearchResponse = {
  chunks: RagChunk[]
}

export type KnowledgeChunkResponse = {
  id: string
  documentId: string
  documentName: string
  content: string
  ordinal: number
}

export type ApiErrorResponse = {
  error: string
}

export type HealthResponse = {
  ok: boolean
  name: string
  database: string
  embeddings: boolean
}

export type ApiInfoResponse = {
  name: string
  message: string
}
