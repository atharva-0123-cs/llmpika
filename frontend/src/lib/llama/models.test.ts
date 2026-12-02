import { describe, expect, it } from 'vitest'
import { normalizeApiKey, requestHeaders } from './models'

describe('normalizeApiKey', () => {
  it('removes typographic quotes pasted around a key', () => {
    expect(normalizeApiKey(' “sk-test-key” ')).toBe('sk-test-key')
  })

  it('removes zero-width characters, line breaks, and outer quotes', () => {
    expect(normalizeApiKey('\n"sk-test\u200b-key"\r\n')).toBe('sk-test-key')
  })

  it('rejects remaining non-ASCII characters', () => {
    expect(() => normalizeApiKey('sk-test-🔑')).toThrow('unsupported characters')
  })
})

describe('requestHeaders', () => {
  it('keeps Authorization ASCII-safe for pasted keys', () => {
    const headers = requestHeaders('“sk-test-key”') as Record<string, string>
    expect(headers.Authorization).toBe('Bearer sk-test-key')
  })
})
