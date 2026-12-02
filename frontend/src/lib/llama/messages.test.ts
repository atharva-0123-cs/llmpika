import { describe, expect, it } from 'vitest'
import type { ThreadMessage } from '@assistant-ui/react'
import { clipText, toOpenAIMessages, trimHistory } from './messages'

function message(
  role: ThreadMessage['role'],
  content: ThreadMessage['content'],
  attachments: ThreadMessage['attachments'] = [],
): ThreadMessage {
  return {
    id: crypto.randomUUID(),
    role,
    createdAt: new Date(),
    content,
    attachments,
    metadata: { custom: {} },
  } as unknown as ThreadMessage
}

function text(value: string) {
  return [{ type: 'text' as const, text: value }]
}

describe('toOpenAIMessages', () => {
  it('puts the system prompt and thread system messages first', () => {
    const result = toOpenAIMessages(
      [
        message('system', text('Thread instructions')),
        message('user', text('Hello')),
        message('assistant', [
          { type: 'reasoning', text: 'thinking' },
          { type: 'text', text: 'Hi!' },
        ]),
      ],
      { systemPrompt: 'Be brief' },
    )

    expect(result).toEqual([
      { role: 'system', content: 'Be brief\n\nThread instructions' },
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi!' },
    ])
  })

  it('converts images to OpenAI content parts', () => {
    const result = toOpenAIMessages([
      message('user', [
        { type: 'text', text: 'What is this?' },
        { type: 'image', image: 'data:image/png;base64,abc' },
      ]),
    ])

    expect(result).toEqual([
      {
        role: 'user',
        content: [
          { type: 'text', text: 'What is this?' },
          {
            type: 'image_url',
            image_url: { url: 'data:image/png;base64,abc' },
          },
        ],
      },
    ])
  })

  it('includes text and image attachment content', () => {
    const result = toOpenAIMessages([
      message('user', text('Describe these'), [
        {
          id: 'file-1',
          type: 'document',
          name: 'example.ts',
          status: { type: 'complete' },
          content: [{ type: 'text', text: 'export const answer = 42' }],
        },
        {
          id: 'image-1',
          type: 'image',
          name: 'pixel.png',
          status: { type: 'complete' },
          content: [
            { type: 'image', image: 'data:image/png;base64,abc' },
          ],
        },
      ]),
    ])

    expect(result).toEqual([
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: 'Describe these\n\nexport const answer = 42',
          },
          {
            type: 'image_url',
            image_url: { url: 'data:image/png;base64,abc' },
          },
        ],
      },
    ])
  })

  it('skips empty messages', () => {
    expect(
      toOpenAIMessages([
        message('user', text('   ')),
        message('assistant', text('')),
      ]),
    ).toEqual([])
  })
})

describe('trimHistory', () => {
  it('keeps the newest messages within the budget', () => {
    const history = Array.from({ length: 10 }, (_, index) => ({
      role: 'user' as const,
      content: `${index}:${'x'.repeat(4000)}`,
    }))

    const result = trimHistory(history, 2500)
    expect(result).toHaveLength(2)
    expect(result[1]).toBe(history[9])
  })
})

describe('clipText', () => {
  it('truncates long text from the middle', () => {
    const result = clipText('a'.repeat(100), 20)
    expect(result).toContain('content truncated')
    expect(result.startsWith('a'.repeat(16))).toBe(true)
    expect(result.endsWith('a'.repeat(4))).toBe(true)
  })
})
