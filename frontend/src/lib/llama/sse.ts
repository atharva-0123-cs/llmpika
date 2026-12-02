export type SSEFrame = {
  event?: string
  data: string
}

export function parseSSEFrame(raw: string): SSEFrame | null {
  let event: string | undefined
  const dataLines: string[] = []

  for (const line of raw.split('\n')) {
    if (!line || line.startsWith(':')) continue
    if (line.startsWith('event:')) {
      event = line.slice(6).trimStart()
      continue
    }
    if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart())
    }
  }

  if (dataLines.length === 0) return null
  return { event, data: dataLines.join('\n') }
}

export async function* readSSE(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<SSEFrame, void, unknown> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')

      let boundary = buffer.indexOf('\n\n')
      while (boundary !== -1) {
        const raw = buffer.slice(0, boundary)
        buffer = buffer.slice(boundary + 2)
        const frame = parseSSEFrame(raw)
        if (frame) yield frame
        boundary = buffer.indexOf('\n\n')
      }
    }

    buffer += decoder.decode()
    const frame = parseSSEFrame(buffer.replace(/\r\n/g, '\n'))
    if (frame) yield frame
  } finally {
    reader.releaseLock()
  }
}
