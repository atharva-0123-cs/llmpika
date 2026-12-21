import { api } from './api'

export type ChatSearchMatch = {
  remoteId: string
  title?: string
  lastMessageAt?: string
  snippet?: string
  matchedIn?: 'title' | 'message'
  role?: 'user' | 'assistant'
}

export type RecentChat = {
  remoteId: string
  title?: string
  lastMessageAt?: string
}

export async function searchChats(
  query: string,
  signal?: AbortSignal,
): Promise<ChatSearchMatch[]> {
  const params = new URLSearchParams({ q: query })
  const data = await api<{ results: ChatSearchMatch[] }>(
    `/api/threads/search?${params.toString()}`,
    { signal },
  )
  return data.results
}

export async function listRecentChats(
  signal?: AbortSignal,
): Promise<RecentChat[]> {
  const data = await api<{ threads: RecentChat[] }>('/api/threads', { signal })
  return data.threads.slice(0, 8)
}
