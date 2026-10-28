import { existsSync } from 'node:fs'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { db } from './db'
import { knowledge } from './routes/knowledge'
import { memories } from './routes/memories'
import { threads } from './routes/threads'
import { embeddingsEnabled } from './rag'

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

app.get('/api/health', (c) =>
  c.json({
    ok: true,
    name: 'PIKA',
    database: process.env.PIKA_DB_PATH ?? 'data/pika.db',
    embeddings: embeddingsEnabled(),
  }),
)

app.route('/api/threads', threads)
app.route('/api/memories', memories)
app.route('/api/knowledge', knowledge)

app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404))

const distIndex = './dist/index.html'
if (existsSync(distIndex)) {
  app.use('*', serveStatic({ root: './dist' }))
  app.get('*', serveStatic({ path: distIndex }))
} else {
  app.get('/', (c) =>
    c.json({
      name: 'PIKA API',
      message: 'Frontend build not found. Run pnpm dev for the Vite app.',
    }),
  )
}

const port = Number(process.env.PIKA_PORT ?? 8787)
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
