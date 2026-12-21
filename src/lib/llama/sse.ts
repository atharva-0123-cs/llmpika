import { createParser, type EventSourceMessage } from 'eventsource-parser'

export type SSEFrame = {
  event?: string
  data: string
}

function toFrame(event: EventSourceMessage): SSEFrame {
  return { event: event.event, data: event.data }
}

export function parseSSEFrame(raw: string): SSEFrame | null {
  const frames: SSEFrame[] = []
  const parser = createParser({
    onEvent: (event) => frames.push(toFrame(event)),
  })
  parser.feed(`${raw}\n\n`)
  return frames[0] ?? null
}

export async function* readSSE(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<SSEFrame, void, unknown> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  const frames: SSEFrame[] = []
  const parser = createParser({
    onEvent: (event) => frames.push(toFrame(event)),
  })

  const flush = function* () {
    while (frames.length > 0) {
      const frame = frames.shift()
      if (frame) yield frame
    }
  }

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      parser.feed(decoder.decode(value, { stream: true }))
      yield* flush()
    }

    const tail = decoder.decode()
    if (tail) parser.feed(tail)
    parser.feed('\n\n')
    yield* flush()
  } finally {
    reader.releaseLock()
  }
}
