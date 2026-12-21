import type { ThreadMessage, ThreadUserMessage } from '@assistant-ui/react'
import { countTokens } from 'gpt-tokenizer'
import type { OpenAIContentPart, OpenAIMessage } from './types'

const MAX_MESSAGE_CHARS = 20_000
const DEFAULT_HISTORY_TOKENS = 6_000
const IMAGE_TOKEN_ESTIMATE = 1_000

export function clipText(text: string, maxChars = MAX_MESSAGE_CHARS): string {
  if (text.length <= maxChars) return text
  const head = Math.floor(maxChars * 0.8)
  const tail = maxChars - head
  return `${text.slice(0, head)}\n\n[... content truncated ...]\n\n${text.slice(-tail)}`
}

export function messageText(message: ThreadMessage): string {
  return message.content
    .map((part) => (part.type === 'text' ? part.text : ''))
    .filter(Boolean)
    .join('\n')
}

export function userContent(message: ThreadUserMessage): OpenAIContentPart[] {
  const parts: OpenAIContentPart[] = []
  let textParts: string[] = []
  const content = [
    ...message.content,
    ...message.attachments.flatMap((attachment) => attachment.content),
  ]

  const flushText = () => {
    const text = textParts.join('\n\n').trim()
    if (text) parts.push({ type: 'text', text: clipText(text) })
    textParts = []
  }

  for (const part of content) {
    if (part.type === 'text') {
      textParts.push(part.text)
    } else if (part.type === 'image') {
      flushText()
      parts.push({ type: 'image_url', image_url: { url: part.image } })
    }
  }

  flushText()
  return parts
}

export function estimateTokens(message: OpenAIMessage): number {
  if (typeof message.content === 'string') {
    return countTokens(message.content)
  }
  return message.content.reduce((total, part) => {
    if (part.type === 'text') return total + countTokens(part.text)
    return total + IMAGE_TOKEN_ESTIMATE
  }, 0)
}

export function trimHistory(
  messages: OpenAIMessage[],
  budgetTokens = DEFAULT_HISTORY_TOKENS,
): OpenAIMessage[] {
  const selected: OpenAIMessage[] = []
  let used = 0

  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]
    if (!message) continue
    const cost = estimateTokens(message)
    if (selected.length >= 2 && used + cost > budgetTokens) break
    selected.unshift(message)
    used += cost
  }

  return selected
}

export function toOpenAIMessages(
  messages: readonly ThreadMessage[],
  options: {
    systemPrompt?: string
    historyTokens?: number
  } = {},
): OpenAIMessage[] {
  const systemParts: string[] = []
  const history: OpenAIMessage[] = []

  for (const message of messages) {
    if (message.role === 'system') {
      const text = messageText(message).trim()
      if (text) systemParts.push(text)
      continue
    }

    if (message.role === 'assistant') {
      const text = messageText(message).trim()
      if (text) history.push({ role: 'assistant', content: clipText(text) })
      continue
    }

    const content = userContent(message)
    if (content.length === 0) continue

    const onlyText = content.every((part) => part.type === 'text')
    if (onlyText) {
      const text = content.map((part) => (part.type === 'text' ? part.text : '')).join('')
      if (!text.trim()) continue
      history.push({ role: 'user', content: text })
    } else {
      history.push({ role: 'user', content })
    }
  }

  const systemPrompt = options.systemPrompt?.trim()
  if (systemPrompt) systemParts.unshift(systemPrompt)

  const trimmed = trimHistory(history, options.historyTokens)
  const system: OpenAIMessage[] =
    systemParts.length > 0
      ? [{ role: 'system', content: systemParts.join('\n\n') }]
      : []

  return [...system, ...trimmed]
}
