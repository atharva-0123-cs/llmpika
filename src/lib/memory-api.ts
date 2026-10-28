import { api, apiJson } from '@/lib/api'

export type Memory = {
  id: string
  content: string
  tags: string[]
  pinned: boolean
  createdAt: number
  updatedAt: number
}

export async function listMemories(): Promise<Memory[]> {
  const data = await api<{ memories: Memory[] }>('/api/memories')
  return data.memories
}

export async function addMemory(
  content: string,
  options: { tags?: string[]; pinned?: boolean } = {},
): Promise<Memory> {
  return apiJson<Memory>('/api/memories', 'POST', {
    content,
    tags: options.tags ?? [],
    pinned: options.pinned ?? false,
  })
}

export async function updateMemory(
  id: string,
  update: { content?: string; tags?: string[]; pinned?: boolean },
): Promise<Memory> {
  return apiJson<Memory>(
    `/api/memories/${encodeURIComponent(id)}`,
    'PATCH',
    update,
  )
}

export async function deleteMemory(id: string): Promise<void> {
  return api<void>(`/api/memories/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}

export async function memoryContext(
  query: string,
  limit = 8,
): Promise<Memory[]> {
  const params = new URLSearchParams({ q: query, limit: String(limit) })
  const data = await api<{ memories: Memory[] }>(
    `/api/memories/context?${params.toString()}`,
  )
  return data.memories
}
