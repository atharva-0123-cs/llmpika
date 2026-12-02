import { describe, expect, it } from 'vitest'
import { parseSSEFrame, readSSE } from './sse'

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  })
}

describe('parseSSEFrame', () => {
  it('parses data lines', () => {
    expect(parseSSEFrame('data: {"a":1}')).toEqual({ data: '{"a":1}' })
  })

  it('joins multi-line data and keeps the event name', () => {
    expect(parseSSEFrame('event: message\ndata: first\ndata: second')).toEqual({
      event: 'message',
      data: 'first\nsecond',
    })
  })

  it('ignores comments and empty frames', () => {
    expect(parseSSEFrame(': keep-alive')).toBeNull()
  })
})

describe('readSSE', () => {
  it('handles frames split across chunks and CRLF endings', async () => {
    const frames = []
    const stream = streamOf([
      'data: {"content":"Hel',
      'lo"}\r\n\r\n: comment\r\n\r\n',
      'data: [DONE]\n\n',
    ])

    for await (const frame of readSSE(stream)) frames.push(frame)

    expect(frames).toEqual([
      { event: undefined, data: '{"content":"Hello"}' },
      { event: undefined, data: '[DONE]' },
    ])
  })

  it('flushes the final frame without a trailing blank line', async () => {
    const frames = []
    for await (const frame of readSSE(streamOf(['data: tail']))) {
      frames.push(frame)
    }
    expect(frames).toEqual([{ event: undefined, data: 'tail' }])
  })
})
