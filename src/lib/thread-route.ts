import { validate as validateUuid } from 'uuid'

const LEGACY_THREAD_ID_PATTERN = /^__LOCALID_[0-9a-z]+$/i
const THREAD_HASH_PATTERN = /^#\/chat\/([^/?#]+)\/?$/

export function isUuid(value: string): boolean {
  return validateUuid(value)
}

export function isThreadId(value: string): boolean {
  return isUuid(value) || LEGACY_THREAD_ID_PATTERN.test(value)
}

export function threadIdFromHash(hash: string): string | undefined {
  const match = THREAD_HASH_PATTERN.exec(hash)
  if (!match) return undefined

  let decoded: string
  try {
    decoded = decodeURIComponent(match[1])
  } catch {
    return undefined
  }
  return isThreadId(decoded) ? decoded : undefined
}

export function threadHash(threadId: string | undefined): string {
  return threadId ? `#/chat/${encodeURIComponent(threadId)}` : ''
}
