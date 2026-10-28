import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkConnection } from './health'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('checkConnection', () => {
  it('skips the llama.cpp health endpoint for external providers', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: [{ id: 'gemini-2.5-flash' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await checkConnection({
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
      apiKey: 'test-key',
      provider: 'external',
    })

    expect(result.online).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://generativelanguage.googleapis.com/v1beta/openai/models',
    )
  })

  it('checks health first for a local server', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 'ok' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
    vi.stubGlobal('fetch', fetchMock)

    const result = await checkConnection({
      baseUrl: 'http://llama.test/v1',
      provider: 'local',
    })

    expect(result).toEqual({ online: true, detail: 'Server online' })
    expect(fetchMock.mock.calls[0][0]).toBe('http://llama.test/health')
  })
})
