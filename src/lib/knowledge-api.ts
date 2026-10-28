import { api, apiJson } from '@/lib/api'

export type KnowledgeDocument = {
  id: string
  name: string
  mime: string | null
  size: number
  chunkCount: number
  createdAt: number
}

export type RagChunk = {
  id: string
  documentId: string
  documentName: string
  content: string
  score: number
}

export async function listDocuments(): Promise<{
  documents: KnowledgeDocument[]
  embeddings: boolean
}> {
  return api('/api/knowledge/documents')
}

export async function uploadDocument(
  file: File,
): Promise<KnowledgeDocument> {
  const form = new FormData()
  form.append('file', file)
  return api<KnowledgeDocument>('/api/knowledge/documents', {
    method: 'POST',
    body: form,
  })
}

export async function addNote(
  name: string,
  content: string,
): Promise<KnowledgeDocument> {
  return apiJson<KnowledgeDocument>(
    '/api/knowledge/documents',
    'POST',
    { name, content },
  )
}

export async function deleteDocument(id: string): Promise<void> {
  return api<void>(`/api/knowledge/documents/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}

export async function searchKnowledge(
  query: string,
  limit: number,
): Promise<RagChunk[]> {
  const data = await apiJson<{ chunks: RagChunk[] }>(
    '/api/knowledge/search',
    'POST',
    { query, limit },
  )
  return data.chunks
}
