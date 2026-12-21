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

export type ThreadSearchResult = ThreadMetadata & {
  snippet?: string
  matchedIn: 'title' | 'message'
  role?: 'user' | 'assistant'
}

export type ThreadSearchResponse = {
  results: ThreadSearchResult[]
}

export type StoredThreadMessage = {
  parentId: string | null
  message: JsonObject
}

export type ThreadMessagesResponse = {
  headId: string | null
  messages: StoredThreadMessage[]
}

export type ApiErrorResponse = {
  error: string
}

export type HealthResponse = {
  ok: boolean
  name: string
  database: string
}

export type ApiInfoResponse = {
  name: string
  message: string
}
