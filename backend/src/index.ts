import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { closeDb, connectDb } from './db'
import { auth } from './routes/auth'
import { knowledge } from './routes/knowledge'
import { memories } from './routes/memories'
import { threads } from './routes/threads'
import { embeddingsEnabled } from './rag'

const app = new Hono()
const MAX_API_BODY_BYTES = 6 * 1024 * 1024
const corsOrigins = (process.env.PIKA_CORS_ORIGIN ?? 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

app.use('*', logger())
app.use('*', async (c, next) => {
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('X-Frame-Options', 'DENY')
  c.header('Referrer-Policy', 'no-referrer')
  c.header('Cross-Origin-Opener-Policy', 'same-origin')
  c.header('Cross-Origin-Resource-Policy', 'cross-origin')
  c.header(
    'Content-Security-Policy',
    "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
  )
  await next()
})

if (corsOrigins.length > 0) {
  app.use(
    '/api/*',
    cors({
      origin: corsOrigins.includes('*') ? '*' : corsOrigins,
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
      maxAge: 86400,
    }),
  )
}

app.use('/api/*', async (c, next) => {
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
    database: 'mongodb',
    embeddings: embeddingsEnabled(),
  }),
)

app.route('/api/auth', auth)
app.route('/api/threads', threads)
app.route('/api/memories', memories)
app.route('/api/knowledge', knowledge)

app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404))

app.get('/', (c) =>
  c.json({
    name: 'PIKA API',
    message: 'The frontend runs separately. See docker-compose.yml.',
  }),
)

const port = Number(process.env.PIKA_PORT ?? 8788)
const hostname = process.env.PIKA_HOST ?? '0.0.0.0'

async function main() {
  await connectDb()
  const server = serve({ fetch: app.fetch, port, hostname }, (info) => {
    console.log(`PIKA API listening on http://localhost:${info.port}`)
  })

  const shutdown = () => {
    server.close(() => {
      void closeDb().finally(() => process.exit(0))
    })
  }

  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

main().catch((error) => {
  console.error('[pika] failed to start API:', error)
  process.exit(1)
})
