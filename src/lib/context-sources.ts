import type { RagChunk } from '@/lib/knowledge-api'
import type { Memory } from '@/lib/memory-api'

export type RagMetadata = {
  sources: RagChunk[]
}

export type LocalSearchMetadata = {
  query: string
  scope: 'knowledge' | 'memory' | 'both'
  status: 'searching' | 'complete'
  matches?: number
}

export function buildMemoryPrompt(memories: Memory[]): string {
  if (memories.length === 0) return ''
  return [
    'Long-term memories about this user. Use them only when relevant, never invent additional facts, and do not mention this memory block directly.',
    ...memories.map((memory, index) => `${index + 1}. ${memory.content}`),
  ].join('\n')
}

export function buildRagPrompt(chunks: RagChunk[]): string {
  if (chunks.length === 0) return ''
  const excerpts = chunks
    .map(
      (chunk, index) =>
        `[${index + 1}] Source: ${chunk.documentName}\n${chunk.content}`,
    )
    .join('\n\n')
  return [
    'Local knowledge excerpts retrieved from the user\'s own library. Ground answers in these excerpts when they are relevant. Cite them inline as [Source: document name]. If the excerpts do not answer the question, say so instead of guessing.',
    excerpts,
  ].join('\n\n')
}
