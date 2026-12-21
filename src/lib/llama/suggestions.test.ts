import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaultSettings, useSettingsStore } from '@/lib/settings-store'
import {
  generatePromptSuggestions,
  parseSuggestions,
} from './suggestions'

afterEach(() => {
  vi.unstubAllGlobals()
  useSettingsStore.setState(defaultSettings)
})

describe('parseSuggestions', () => {
  it('parses a JSON array wrapped in markdown', () => {
    const raw = [
      '```json',
      '[',
      '  {"title":"Plan a trip","prompt":"Plan a three-day trip to Kyoto."},',
      '  {"title":"Debug code","prompt":"Explain how to debug a memory leak in Node.js."}',
      ']',
      '```',
    ].join('\n')

    expect(parseSuggestions(raw)).toEqual([
      { title: 'Plan a trip', prompt: 'Plan a three-day trip to Kyoto.' },
      {
        title: 'Debug code',
        prompt: 'Explain how to debug a memory leak in Node.js.',
      },
    ])
  })

  it('drops invalid entries, duplicates, and extra results', () => {
    const raw = JSON.stringify([
      { title: 'One', prompt: 'First prompt' },
      { title: 'One again', prompt: 'First prompt' },
      { title: '', prompt: 'Missing title' },
      { title: 'Two', prompt: 'Second prompt' },
      { title: 'Three', prompt: 'Third prompt' },
    ])

    expect(parseSuggestions(raw, 2)).toEqual([
      { title: 'One', prompt: 'First prompt' },
      { title: 'Two', prompt: 'Second prompt' },
    ])
  })

  it('returns an empty list for invalid output', () => {
    expect(parseSuggestions('Here are some ideas:')).toEqual([])
  })
})

describe('generatePromptSuggestions', () => {
  it('uses the AI SDK to generate structured suggestions', async () => {
    useSettingsStore.setState({
      ...defaultSettings,
      provider: 'local',
      localBaseUrl: 'http://llama.test/v1',
      localApiKey: '',
      model: 'test-model',
    })
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'chatcmpl-1',
          object: 'chat.completion',
          created: 1,
          model: 'test-model',
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: JSON.stringify({
                  suggestions: [
                    { title: 'Write tests', prompt: 'Write unit tests for the parser.' },
                    { title: 'Plan a trip', prompt: 'Plan a weekend trip to Kyoto.' },
                  ],
                }),
              },
              finish_reason: 'stop',
            },
          ],
          usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    )
    vi.stubGlobal('fetch', fetchMock)

    const suggestions = await generatePromptSuggestions(2, undefined, ['Old idea'])

    expect(suggestions).toEqual([
      { title: 'Write tests', prompt: 'Write unit tests for the parser.' },
      { title: 'Plan a trip', prompt: 'Plan a weekend trip to Kyoto.' },
    ])

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('http://llama.test/v1/chat/completions')
    const body = JSON.parse(String(init?.body))
    expect(body).toMatchObject({
      model: 'test-model',
      max_tokens: 500,
      temperature: 1,
      response_format: { type: 'json_object' },
      chat_template_kwargs: { enable_thinking: false },
    })
    expect(body.messages[0].role).toBe('system')
    expect(body.messages[0].content).toContain('suggestions')
    expect(body.messages[1].content).toContain('Old idea')
  })

  it('returns an empty list when the provider request fails', async () => {
    useSettingsStore.setState({
      ...defaultSettings,
      provider: 'local',
      localBaseUrl: 'http://llama.test/v1',
      model: 'test-model',
    })
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { message: 'offline' } }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )

    await expect(generatePromptSuggestions(2)).resolves.toEqual([])
  })
})
