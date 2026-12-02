import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ChatModelRunResult, ThreadMessage } from '@assistant-ui/react'
import { llamaChatAdapter } from './chat-model-adapter'
import { useModelsStore } from '@/lib/models-store'
import { defaultSettings, useSettingsStore } from '@/lib/settings-store'

const modelId = 'test-model.gguf'

function userMessage(text: string): ThreadMessage {
  return {
    id: 'user-1',
    role: 'user',
    createdAt: new Date(),
    content: [{ type: 'text', text }],
    attachments: [],
    metadata: { custom: {} },
  } as unknown as ThreadMessage
}

function streamFixture(): ReadableStream<Uint8Array> {
  const chunks = [
    'data: {"choices":[{"finish_reason":null,"delta":{"role":"assistant","content":null}}]}\n\n',
    'data: {"choices":[{"finish_reason":null,"delta":{"reasoning_content":"plan "}}]}\n\n',
    'data: {"choices":[{"finish_reason":null,"delta":{"reasoning_content":"more"}}]}\n\n',
    'data: {"choices":[{"finish_reason":null,"delta":{"content":"Hello"}}]}\n\n',
    'data: {"choices":[{"finish_reason":"stop","delta":{"content":" world"}}]}\n\n',
    'data: {"choices":[],"usage":{"completion_tokens":3,"prompt_tokens":11,"total_tokens":14},"timings":{"predicted_n":3,"predicted_per_second":10.5}}\n\n',
    'data: [DONE]\n\n',
  ]
  const encoder = new TextEncoder()
  const payload = chunks.join('')
  const parts = [payload.slice(0, 17), payload.slice(17, 180), payload.slice(180)]

  return new ReadableStream({
    start(controller) {
      for (const part of parts) controller.enqueue(encoder.encode(part))
      controller.close()
    },
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
  useSettingsStore.setState(defaultSettings)
  useModelsStore.setState({
    models: [],
    status: 'idle',
    error: null,
    lastUpdated: null,
  })
})

describe('llamaChatAdapter', () => {
  it('streams reasoning and text and attaches usage timing', async () => {
    useSettingsStore.setState({
      ...defaultSettings,
      memoryEnabled: false,
      ragEnabled: false,
      provider: 'local',
      localBaseUrl: 'http://llama.test/v1',
      model: modelId,
      thinking: false,
      maxTokens: 64,
    })
    useModelsStore.setState({
      models: [
        {
          id: modelId,
          name: modelId,
          capabilities: ['completion'],
          raw: {},
        },
      ],
      status: 'ready',
    })

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(streamFixture(), {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const options = {
      messages: [userMessage('Hi')],
      abortSignal: new AbortController().signal,
      runConfig: {},
      context: {},
      unstable_getMessage: () => userMessage('Hi'),
    }

    const updates: ChatModelRunResult[] = []
    const generator = llamaChatAdapter.run(options) as AsyncGenerator<ChatModelRunResult>
    for await (const update of generator) updates.push(update)

    expect(updates.length).toBeGreaterThan(2)
    const final = updates.at(-1)
    expect(final?.content).toEqual([
      { type: 'reasoning', text: 'plan more' },
      { type: 'text', text: 'Hello world' },
    ])
    expect(final?.metadata?.timing).toMatchObject({
      tokenCount: 3,
      tokensPerSecond: 10.5,
      toolCallCount: 0,
    })
    expect(final?.metadata?.timing?.firstTokenTime).toBeTypeOf('number')
    expect(final?.metadata?.custom).toMatchObject({
      stats: {
        finishReason: 'stop',
        usage: { completion_tokens: 3, prompt_tokens: 11 },
      },
    })

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('http://llama.test/v1/chat/completions')
    const body = JSON.parse(String(init?.body))
    expect(body).toMatchObject({
      model: modelId,
      stream: true,
      stream_options: { include_usage: true },
      chat_template_kwargs: { enable_thinking: false },
    })
    expect(body).not.toHaveProperty('max_tokens')
    expect(body).not.toHaveProperty('temperature')
    expect(body.messages).toEqual([{ role: 'user', content: 'Hi' }])
  })

  it('uses the selected external provider and omits local-only options', async () => {
    useSettingsStore.setState({
      ...defaultSettings,
      memoryEnabled: false,
      ragEnabled: false,
      provider: 'external',
      externalProvider: 'gemini',
      externalApiKey: 'test-key',
      model: 'gemini-2.5-flash',
      temperature: 0.4,
      maxTokens: 128,
    })
    useModelsStore.setState({
      models: [
        {
          id: 'gemini-2.5-flash',
          name: 'Gemini 2.5 Flash',
          capabilities: [],
          raw: {},
        },
      ],
      status: 'ready',
    })

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(streamFixture(), {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const generator = llamaChatAdapter.run({
      messages: [userMessage('Hi')],
      abortSignal: new AbortController().signal,
      runConfig: {},
      context: {},
    } as never) as AsyncGenerator<ChatModelRunResult>

    for await (const _update of generator) {
      // consume the stream
    }

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    )
    expect(
      (init?.headers as Record<string, string> | undefined)?.Authorization,
    ).toBe(
      'Bearer test-key',
    )
    const body = JSON.parse(String(init?.body))
    expect(body).toMatchObject({
      model: 'gemini-2.5-flash',
      temperature: 0.4,
      max_tokens: 128,
    })
    expect(body).not.toHaveProperty('chat_template_kwargs')
  })

  it('fails clearly when no model is selected', async () => {
    useSettingsStore.setState({ ...defaultSettings, model: '' })

    const generator = llamaChatAdapter.run({
      messages: [userMessage('Hi')],
      abortSignal: new AbortController().signal,
      runConfig: {},
      context: {},
    } as never) as AsyncGenerator<ChatModelRunResult>

    await expect(generator.next()).rejects.toThrow('No model selected')
  })

  it('surfaces llama.cpp error messages', async () => {
    useSettingsStore.setState({
      ...defaultSettings,
      memoryEnabled: false,
      ragEnabled: false,
      provider: 'local',
      localBaseUrl: 'http://llama.test/v1',
      model: modelId,
    })
    useModelsStore.setState({
      models: [
        { id: modelId, name: modelId, capabilities: ['completion'], raw: {} },
      ],
      status: 'ready',
    })
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { message: 'model not loaded' } }), {
          status: 500,
        }),
      ),
    )

    const generator = llamaChatAdapter.run({
      messages: [userMessage('Hi')],
      abortSignal: new AbortController().signal,
      runConfig: {},
      context: {},
    } as never) as AsyncGenerator<ChatModelRunResult>

    await expect(generator.next()).rejects.toThrow('model not loaded')
  })
})
