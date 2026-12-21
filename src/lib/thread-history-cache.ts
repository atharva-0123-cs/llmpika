import type { ThreadMessage } from '@assistant-ui/react'
import { LruCache } from '@/lib/lru-cache'

export const THREAD_HISTORY_CACHE_LIMIT = 5

export type StoredThreadMessage = {
  parentId: string | null
  message: ThreadMessage
}

export type StoredRepository = {
  headId?: string | null
  messages: StoredThreadMessage[]
}

function copyRepository(repository: StoredRepository): StoredRepository {
  return {
    ...(repository.headId !== undefined ? { headId: repository.headId } : {}),
    messages: [...repository.messages],
  }
}

export class ThreadHistoryCache {
  private readonly cache: LruCache<string, StoredRepository>

  constructor(capacity = THREAD_HISTORY_CACHE_LIMIT) {
    this.cache = new LruCache(capacity)
  }

  get size(): number {
    return this.cache.size
  }

  has(remoteId: string): boolean {
    return this.cache.has(remoteId)
  }

  get(remoteId: string): StoredRepository | undefined {
    const repository = this.cache.get(remoteId)
    return repository ? copyRepository(repository) : undefined
  }

  set(remoteId: string, repository: StoredRepository): void {
    this.cache.set(remoteId, copyRepository(repository))
  }

  upsert(
    remoteId: string,
    item: StoredThreadMessage,
    options: { head: boolean },
  ): void {
    const repository = this.cache.get(remoteId)
    if (!repository) return
    const index = repository.messages.findIndex(
      (entry) => entry.message.id === item.message.id,
    )
    if (index === -1) {
      repository.messages.push(item)
    } else {
      repository.messages[index] = item
    }
    if (options.head) repository.headId = item.message.id
    this.cache.set(remoteId, repository)
  }

  removeMessages(remoteId: string, ids: readonly string[]): void {
    const repository = this.cache.get(remoteId)
    if (!repository) return
    const removed = new Set(ids)
    repository.messages = repository.messages.filter(
      (entry) => !removed.has(entry.message.id),
    )
    if (repository.headId && removed.has(repository.headId)) {
      repository.headId = repository.messages.at(-1)?.message.id ?? null
    }
    this.cache.set(remoteId, repository)
  }

  delete(remoteId: string): void {
    this.cache.delete(remoteId)
  }

  clear(): void {
    this.cache.clear()
  }
}

export const threadHistoryCache = new ThreadHistoryCache()
