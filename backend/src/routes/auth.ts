import { Hono, type Context } from 'hono'
import {
  createSession,
  hashPassword,
  issueToken,
  requireAuth,
  revokeSession,
  toPublicUser,
  verifyPassword,
  type AuthEnv,
} from '../auth'
import { getDb, type SessionDoc, type UserDoc } from '../db'

const auth = new Hono<AuthEnv>()

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MIN_PASSWORD_LENGTH = 8
const MAX_PASSWORD_LENGTH = 200

async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T
  } catch {
    return null
  }
}

function normalizeCredentials(body: { email?: string; password?: string } | null) {
  const email = body?.email?.trim().toLowerCase() ?? ''
  const password = body?.password ?? ''
  return { email, password }
}

function validateCredentials(email: string, password: string): string | null {
  if (!EMAIL_PATTERN.test(email)) return 'Enter a valid email address'
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return 'Password is too long'
  }
  return null
}

async function startSession(
  c: Context<AuthEnv>,
  user: UserDoc,
  status: 200 | 201 = 200,
): Promise<Response> {
  const sessionId = await createSession(
    user._id,
    c.req.header('user-agent') ?? null,
  )
  const token = await issueToken(user, sessionId)
  return c.json({ token, user: toPublicUser(user) }, status)
}

auth.post('/register', async (c) => {
  const body = await readJson<{ email?: string; password?: string }>(c.req.raw)
  const { email, password } = normalizeCredentials(body)
  const error = validateCredentials(email, password)
  if (error) return c.json({ error }, 400)

  const database = getDb()
  const existing = await database
    .collection<UserDoc>('users')
    .findOne({ email })
  if (existing) {
    return c.json({ error: 'An account with this email already exists' }, 409)
  }

  const now = Date.now()
  const user: UserDoc = {
    _id: crypto.randomUUID(),
    email,
    passwordHash: await hashPassword(password),
    createdAt: now,
    updatedAt: now,
  }

  try {
    await database.collection<UserDoc>('users').insertOne(user)
  } catch (insertError) {
    if (
      insertError &&
      typeof insertError === 'object' &&
      'code' in insertError &&
      insertError.code === 11000
    ) {
      return c.json({ error: 'An account with this email already exists' }, 409)
    }
    throw insertError
  }

  return startSession(c, user, 201)
})

auth.post('/login', async (c) => {
  const body = await readJson<{ email?: string; password?: string }>(c.req.raw)
  const { email, password } = normalizeCredentials(body)
  if (!email || !password) {
    return c.json({ error: 'Email and password are required' }, 400)
  }

  const user = await getDb()
    .collection<UserDoc>('users')
    .findOne({ email })
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return c.json({ error: 'Invalid email or password' }, 401)
  }

  return startSession(c, user)
})

auth.get('/me', requireAuth, (c) => c.json({ user: c.get('user') }))

auth.post('/logout', requireAuth, async (c) => {
  await revokeSession(c.get('sessionId'))
  return c.body(null, 204)
})

auth.get('/sessions', requireAuth, async (c) => {
  const sessions = await getDb()
    .collection<SessionDoc>('sessions')
    .find({
      userId: c.get('user').id,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    })
    .sort({ createdAt: -1 })
    .toArray()

  return c.json({
    sessions: sessions.map((session) => ({
      id: session._id,
      createdAt: session.createdAt,
      expiresAt: session.expiresAt,
      userAgent: session.userAgent,
      current: session._id === c.get('sessionId'),
    })),
  })
})

auth.delete('/sessions/:id', requireAuth, async (c) => {
  const sessionId = c.req.param('id')
  await getDb()
    .collection<SessionDoc>('sessions')
    .updateOne(
      { _id: sessionId, userId: c.get('user').id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    )
  return c.body(null, 204)
})

export { auth }
