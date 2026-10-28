import type {
  ChatModelAdapter,
  ChatModelRunResult,
  ThreadAssistantMessagePart,
  ThreadMessage,
} from '@assistant-ui/react'
import { getConnectionConfig, useSettingsStore } from '@/lib/settings-store'
import {
  buildMemoryPrompt,
  buildRagPrompt,
  type LocalSearchMetadata,
  type RagMetadata,
} from '@/lib/context-sources'
import { searchKnowledge, type RagChunk } from '@/lib/knowledge-api'
import { memoryContext, type Memory } from '@/lib/memory-api'
import {
  buildWebSearchPrompt,
  searchWeb,
  type WebSearchMetadata,
} from '@/lib/web-search'
import { normalizeBaseUrl, requestHeaders } from './models'
import { readSSE } from './sse'
import { messageText, toOpenAIMessages } from './messages'
import type { LlamaStats, LlamaTimings, LlamaUsage } from './types'

type ChatChunk = {
  choices?: Array<{
    delta?: {
      content?: string
      reasoning_content?: string
      reasoning?: string
    }
    finish_reason?: string | null
  }>
  usage?: LlamaUsage
  timings?: LlamaTimings
}

function buildContent(
  reasoning: string,
  text: string,
): ThreadAssistantMessagePart[] {
  const content: ThreadAssistantMessagePart[] = []
  if (reasoning) content.push({ type: 'reasoning', text: reasoning })
  if (text) content.push({ type: 'text', text })
  return content
}

function lastUserQuery(messages: readonly ThreadMessage[]): string {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]
    if (message?.role !== 'user') continue
    return messageText(message).trim()
  }
  return ''
}

async function runWebSearch(
  query: string,
  abortSignal: AbortSignal,
): Promise<WebSearchMetadata> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15_000)
  const abort = () => controller.abort()
  abortSignal.addEventListener('abort', abort, { once: true })

  try {
    return await searchWeb(query, { signal: controller.signal })
  } catch (error) {
    const message = abortSignal.aborted
      ? 'Search cancelled.'
      : controller.signal.aborted
        ? 'Search timed out.'
        : error instanceof Error
          ? error.message
          : 'Search failed.'
    return { query, results: [], status: 'error', error: message }
  } finally {
    clearTimeout(timeout)
    abortSignal.removeEventListener('abort', abort)
  }
}

async function responseError(response: Response): Promise<string> {
  const fallback = `${response.status} ${response.statusText}`.trim()
  try {
    const body = (await response.json()) as {
      error?: { message?: string } | string
      message?: string
    }
    if (typeof body.error === 'string') return body.error
    if (body.error?.message) return body.error.message
    if (body.message) return body.message
  } catch {
    // fall through
  }
  return fallback || 'Request failed'
}

export const llamaChatAdapter: ChatModelAdapter = {
  async *run({ messages, abortSignal }): AsyncGenerator<ChatModelRunResult, void> {
    const settings = useSettingsStore.getState()

    if (!settings.model) {
      throw new Error('No model selected. Choose a model from the prompt box.')
    }

    const { baseUrl: rawBaseUrl, apiKey } = getConnectionConfig(settings)
    const baseUrl = normalizeBaseUrl(rawBaseUrl)
    if (!baseUrl) {
      throw new Error(
        settings.provider === 'local'
          ? 'The llama.cpp server URL is not configured.'
          : 'The external API base URL is not configured.',
      )
    }

    const isLocal = settings.provider === 'local'
    const history: ThreadMessage[] = messages.map((message) => message)
    const query = lastUserQuery(history)

    let memories: Memory[] = []
    let ragChunks: RagChunk[] = []
    let localSearch: LocalSearchMetadata | undefined
    if (query && (settings.memoryEnabled || settings.ragEnabled)) {
      localSearch = {
        query,
        scope:
          settings.memoryEnabled && settings.ragEnabled
            ? 'both'
            : settings.ragEnabled
              ? 'knowledge'
              : 'memory',
        status: 'searching',
      }
      yield { content: [], metadata: { custom: { localSearch } } }
      const results = await Promise.all([
        settings.memoryEnabled
          ? memoryContext(query).catch(() => [] as Memory[])
          : Promise.resolve([] as Memory[]),
        settings.ragEnabled
          ? searchKnowledge(query, settings.ragTopK).catch(() => [] as RagChunk[])
          : Promise.resolve([] as RagChunk[]),
      ])
      memories = results[0]
      ragChunks = results[1]
      localSearch = {
        ...localSearch,
        status: 'complete',
        matches: memories.length + ragChunks.length,
      }
    }
    if (abortSignal.aborted) return

    let webSearch: WebSearchMetadata | undefined
    if (settings.webSearch && !abortSignal.aborted) {
      if (query) {
        webSearch = { query, results: [], status: 'searching' }
        yield { content: [], metadata: { custom: { webSearch } } }
        webSearch = await runWebSearch(query, abortSignal)
      }
      if (abortSignal.aborted) return
    }

    const ragSources: RagMetadata | undefined =
      ragChunks.length > 0 ? { sources: ragChunks } : undefined

    const systemPrompt = [
      settings.systemPrompt,
      buildMemoryPrompt(memories),
      buildRagPrompt(ragChunks),
      webSearch && buildWebSearchPrompt(webSearch),
    ]
      .filter((part): part is string => Boolean(part?.trim()))
      .join('\n\n')

    const body = {
      model: settings.model,
      messages: toOpenAIMessages(history, { systemPrompt }),
      stream: true,
      stream_options: { include_usage: true },
      temperature: isLocal ? undefined : settings.temperature,
      max_tokens:
        isLocal || settings.maxTokens <= 0 ? undefined : settings.maxTokens,
      ...(isLocal
        ? { chat_template_kwargs: { enable_thinking: settings.thinking } }
        : {}),
    }

    const startedAt = Date.now()
    let response: Response
    try {
      response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: requestHeaders(apiKey),
        body: JSON.stringify(body),
        signal: abortSignal,
      })
    } catch (error) {
      if (abortSignal.aborted) return
      const message = error instanceof Error ? error.message : 'Network error'
      throw new Error(`Could not reach ${baseUrl}: ${message}`)
    }

    if (!response.ok) {
      throw new Error(
        `${settings.provider === 'local' ? 'llama.cpp' : 'API'} error: ${await responseError(response)}`,
      )
    }

    if (!response.body) {
      throw new Error('The server returned an empty response body.')
    }

    let text = ''
    let reasoning = ''
    let usage: LlamaUsage | undefined
    let timings: LlamaTimings | undefined
    let finishReason: string | null | undefined
    let firstTokenAt: number | undefined
    let totalChunks = 0
    let lastLength = 0

    try {
      for await (const frame of readSSE(response.body)) {
        if (frame.data === '[DONE]') break

        let chunk: ChatChunk
        try {
          chunk = JSON.parse(frame.data) as ChatChunk
        } catch {
          continue
        }

        if (chunk.usage) usage = chunk.usage
        if (chunk.timings) timings = chunk.timings

        const choice = chunk.choices?.[0]
        if (choice?.finish_reason) finishReason = choice.finish_reason

        const delta = choice?.delta
        const nextReasoning = delta?.reasoning_content ?? delta?.reasoning
        if (nextReasoning) reasoning += nextReasoning
        if (delta?.content) text += delta.content

        const length = text.length + reasoning.length
        if (length > lastLength) {
          if (firstTokenAt === undefined) firstTokenAt = Date.now()
          lastLength = length
          totalChunks += 1
          yield {
            content: buildContent(reasoning, text),
            metadata:
              webSearch || localSearch
                ? { custom: { webSearch, localSearch } }
                : undefined,
          }
        }
      }
    } catch (error) {
      if (abortSignal.aborted) return
      const message = error instanceof Error ? error.message : 'Stream failed'
      throw new Error(`The response stream was interrupted: ${message}`)
    }

    if (abortSignal.aborted) return

    const completedAt = Date.now()
    const totalStreamTime = completedAt - startedAt
    const tokenCount =
      usage?.completion_tokens ??
      timings?.predicted_n ??
      Math.ceil(text.length / 4)
    const tokensPerSecond =
      timings?.predicted_per_second ??
      (totalStreamTime > 0 ? tokenCount / (totalStreamTime / 1000) : undefined)

    const stats: LlamaStats = {
      usage,
      timings,
      finishReason: finishReason ?? null,
      startedAt,
      firstTokenAt,
      completedAt,
    }

    const content = buildContent(reasoning, text)
    if (content.length === 0) {
      throw new Error(
        finishReason === 'length'
          ? 'The response hit the token limit before producing any output.'
          : 'The model returned an empty response.',
      )
    }

    yield {
      content,
      metadata: {
        timing: {
          streamStartTime: startedAt,
          firstTokenTime:
            firstTokenAt === undefined ? undefined : firstTokenAt - startedAt,
          totalStreamTime,
          tokenCount,
          tokensPerSecond,
          totalChunks,
          toolCallCount: 0,
        },
        custom: { stats, webSearch, ragSources, localSearch },
      },
    }
  },
}
