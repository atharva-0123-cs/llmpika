import type {
  ChatModelAdapter,
  ChatModelRunResult,
  ThreadAssistantMessagePart,
} from '@assistant-ui/react'
import { getConnectionConfig, useSettingsStore } from '@/lib/settings-store'
import { networkErrorMessage, responseHttpError } from '@/lib/http-errors'
import { normalizeBaseUrl, requestHeaders } from './models'
import { readSSE } from './sse'
import { toOpenAIMessages } from './messages'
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

const skipThinkingHandlers = new Map<string, () => boolean>()

export function skipThinking(messageId: string): boolean {
  const handler = skipThinkingHandlers.get(messageId)
  return handler?.() ?? false
}

export function skipActiveThinking(): boolean {
  for (const handler of skipThinkingHandlers.values()) {
    if (handler()) return true
  }
  return false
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

export const llamaChatAdapter: ChatModelAdapter = {
  async *run({
    messages,
    abortSignal,
    unstable_assistantMessageId,
  }): AsyncGenerator<ChatModelRunResult, void> {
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
    if (abortSignal.aborted) return

    const baseBody: Record<string, unknown> = {
      model: settings.model,
      messages: toOpenAIMessages(messages, {
        systemPrompt: settings.systemPrompt,
      }),
      stream: true,
      stream_options: { include_usage: true },
      temperature: isLocal ? undefined : settings.temperature,
      max_tokens:
        isLocal || settings.maxTokens <= 0 ? undefined : settings.maxTokens,
    }

    let requestSkip: (() => boolean) | null = null
    const messageId = unstable_assistantMessageId
    const skipHandler = () => requestSkip?.() ?? false
    if (messageId) skipThinkingHandlers.set(messageId, skipHandler)

    const runAttempt = async function* (
      enableThinking: boolean,
      startedAt: number,
      allowSkip: boolean,
    ): AsyncGenerator<ChatModelRunResult, 'done' | 'skipped'> {
      const attemptController = new AbortController()
      const abortAttempt = () => attemptController.abort()
      if (abortSignal.aborted) return 'done'
      abortSignal.addEventListener('abort', abortAttempt, { once: true })

      let skipRequested = false
      let text = ''
      let reasoning = ''
      let usage: LlamaUsage | undefined
      let timings: LlamaTimings | undefined
      let finishReason: string | null | undefined
      let firstTokenAt: number | undefined
      let totalChunks = 0
      let lastLength = 0

      const skip = () => {
        if (skipRequested || text.length > 0) return false
        skipRequested = true
        attemptController.abort()
        return true
      }
      if (isLocal && allowSkip) requestSkip = skip

      try {
        const body = {
          ...baseBody,
          ...(isLocal
            ? { chat_template_kwargs: { enable_thinking: enableThinking } }
            : {}),
        }

        let response: Response
        try {
          response = await fetch(`${baseUrl}/chat/completions`, {
            method: 'POST',
            headers: requestHeaders(apiKey),
            body: JSON.stringify(body),
            signal: attemptController.signal,
          })
        } catch (error) {
          if (abortSignal.aborted || skipRequested) {
            return skipRequested ? 'skipped' : 'done'
          }
          throw new Error(networkErrorMessage(baseUrl, error))
        }

        if (abortSignal.aborted || skipRequested) {
          return skipRequested ? 'skipped' : 'done'
        }

        if (!response.ok) {
          throw new Error(await responseHttpError(response))
        }

        if (!response.body) {
          throw new Error('The server returned an empty response body.')
        }

        try {
          for await (const frame of readSSE(response.body)) {
            if (abortSignal.aborted || skipRequested) {
              return skipRequested ? 'skipped' : 'done'
            }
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
              }
            }
          }
        } catch (error) {
          if (abortSignal.aborted || skipRequested) {
            return skipRequested ? 'skipped' : 'done'
          }
          const message = error instanceof Error ? error.message : 'Stream failed'
          throw new Error(`The response stream was interrupted: ${message}`)
        }

        if (abortSignal.aborted || skipRequested) {
          return skipRequested ? 'skipped' : 'done'
        }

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
            custom: { stats },
          },
        }
        return 'done'
      } finally {
        abortSignal.removeEventListener('abort', abortAttempt)
        if (!attemptController.signal.aborted) attemptController.abort()
        if (requestSkip === skip) requestSkip = null
      }
    }

    const initialStartedAt = Date.now()
    try {
      let skipped = false
      let attempt = 0
      while (true) {
        const startedAt = attempt === 0 ? initialStartedAt : Date.now()
        const enableThinking =
          isLocal && (attempt === 0 ? settings.thinking : false)
        const outcome = yield* runAttempt(enableThinking, startedAt, attempt === 0)
        if (abortSignal.aborted || outcome === 'done' || skipped) return
        skipped = true
        attempt += 1
        yield { content: [] }
      }
    } finally {
      if (messageId && skipThinkingHandlers.get(messageId) === skipHandler) {
        skipThinkingHandlers.delete(messageId)
      }
    }
  },
}
