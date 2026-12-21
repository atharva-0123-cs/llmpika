import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { db } from './db'
import { knowledge } from './routes/knowledge'
import { memories } from './routes/memories'
import { threads } from './routes/threads'
import { embeddingsEnabled } from './rag'
import type { ApiInfoResponse, HealthResponse } from './types'

const app = new Hono()
const corsOrigin = process.env.PIKA_CORS_ORIGIN?.trim()
const MAX_API_BODY_BYTES = 6 * 1024 * 1024

app.use('*', logger())
app.use('*', async (c, next) => {
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('X-Frame-Options', 'DENY')
  c.header('Referrer-Policy', 'no-referrer')
  c.header('Cross-Origin-Opener-Policy', 'same-origin')
  c.header('Cross-Origin-Resource-Policy', 'same-origin')
  c.header(
    'Content-Security-Policy',
    "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
  )
  await next()
})

if (corsOrigin) {
  app.use(
    '/api/*',
    cors({
      origin: corsOrigin,
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type'],
    }),
  )
}

app.use('/api/*', async (c, next) => {
  if (
    !corsOrigin &&
    c.req.header('sec-fetch-site')?.toLowerCase() === 'cross-site'
  ) {
    return c.json({ error: 'Cross-site requests are not allowed' }, 403)
  }
  if (['POST', 'PUT', 'PATCH'].includes(c.req.method)) {
    const length = Number(c.req.header('content-length') ?? '0')
    if (Number.isFinite(length) && length > MAX_API_BODY_BYTES) {
      return c.json({ error: 'Request body is too large' }, 413)
    }
  }
  return next()
})

app.get('/api/health', (c) => {
  const response: HealthResponse = {
    ok: true,
    name: 'PIKA',
    database: process.env.PIKA_DB_PATH ?? 'data/pika.db',
    embeddings: embeddingsEnabled(),
  }
  return c.json(response)
})

app.route('/api/threads', threads)
app.route('/api/memories', memories)
app.route('/api/knowledge', knowledge)

app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404))

app.get('/', (c) => {
  const response: ApiInfoResponse = {
    name: 'PIKA API',
    message: 'API server only. The frontend is hosted separately.',
  }
  return c.json(response)
})

app.all('*', (c) => c.json({ error: 'Not found' }, 404))

const configuredPort = Number(process.env.PIKA_PORT ?? 8787)
const port =
  Number.isInteger(configuredPort) && configuredPort > 0
    ? configuredPort
    : 8787
const server = serve(
  { fetch: app.fetch, port, hostname: process.env.PIKA_HOST ?? '0.0.0.0' },
  (info) => {
    console.log(`PIKA server listening on http://localhost:${info.port}`)
  },
)

const shutdown = () => {
  server.close(() => {
    db.close()
    process.exit(0)
  })
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
