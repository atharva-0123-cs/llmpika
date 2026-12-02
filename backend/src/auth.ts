import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from 'node:crypto'
import { promisify } from 'node:util'
import type { MiddlewareHandler } from 'hono'
import { sign, verify } from 'hono/jwt'
import { getDb, type SessionDoc, type UserDoc } from './db'

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: string,
  keylen: number,
) => Promise<Buffer>

const KEY_LENGTH = 64
const DEFAULT_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7

export type AuthUser = {
  id: string
  email: string
  createdAt: number
}

export type AuthEnv = {
  Variables: {
    user: AuthUser
    sessionId: string
  }
}

function jwtSecret(): string {
  const secret = process.env.PIKA_JWT_SECRET?.trim()
  if (secret) return secret
  if (process.env.NODE_ENV === 'production') {
    throw new Error('PIKA_JWT_SECRET must be set in production')
  }
  return 'pika-dev-secret-change-me'
}

function tokenTtlSeconds(): number {
  const value = Number(process.env.PIKA_JWT_EXPIRES_SECONDS)
  return Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : DEFAULT_TOKEN_TTL_SECONDS
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex')
  const derived = await scrypt(password, salt, KEY_LENGTH)
  return `scrypt$${salt}$${derived.toString('hex')}`
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const [scheme, salt, hash] = stored.split('$')
  if (scheme !== 'scrypt' || !salt || !hash) return false
  const expected = Buffer.from(hash, 'hex')
  if (expected.length === 0) return false
  const derived = await scrypt(password, salt, expected.length)
  return (
    expected.length === derived.length && timingSafeEqual(expected, derived)
  )
}

export function toPublicUser(user: UserDoc): AuthUser {
  return {
    id: user._id,
    email: user.email,
    createdAt: user.createdAt,
  }
}

export async function createSession(
  userId: string,
  userAgent: string | null,
): Promise<string> {
  const sessionId = crypto.randomUUID()
  const now = new Date()
  const session: SessionDoc = {
    _id: sessionId,
    userId,
    createdAt: now,
    expiresAt: new Date(now.getTime() + tokenTtlSeconds() * 1000),
    userAgent: userAgent?.slice(0, 512) ?? null,
    revokedAt: null,
  }
  await getDb().collection<SessionDoc>('sessions').insertOne(session)
  return sessionId
}

export async function issueToken(
  user: UserDoc,
  sessionId: string,
): Promise<string> {
  const issuedAt = Math.floor(Date.now() / 1000)
  return sign(
    {
      sub: user._id,
      email: user.email,
      sid: sessionId,
      iat: issuedAt,
      exp: issuedAt + tokenTtlSeconds(),
    },
    jwtSecret(),
  )
}

export async function revokeSession(sessionId: string): Promise<void> {
  await getDb()
    .collection<SessionDoc>('sessions')
    .updateOne(
      { _id: sessionId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    )
}

export const requireAuth: MiddlewareHandler<AuthEnv> = async (c, next) => {
  const header = c.req.header('authorization') ?? ''
  const token = header.toLowerCase().startsWith('bearer ')
    ? header.slice(7).trim()
    : ''
  if (!token) {
    return c.json({ error: 'Authentication required' }, 401)
  }

  let payload: Record<string, unknown>
  try {
    payload = (await verify(
      token,
      jwtSecret(),
      'HS256',
    )) as Record<string, unknown>
  } catch {
    return c.json({ error: 'Invalid or expired session' }, 401)
  }

  const userId = typeof payload.sub === 'string' ? payload.sub : ''
  const sessionId = typeof payload.sid === 'string' ? payload.sid : ''
  if (!userId || !sessionId) {
    return c.json({ error: 'Invalid session' }, 401)
  }

  const database = getDb()
  const session = await database.collection<SessionDoc>('sessions').findOne({
    _id: sessionId,
    userId,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  })
  if (!session) {
    return c.json({ error: 'Session expired or revoked' }, 401)
  }

  const user = await database
    .collection<UserDoc>('users')
    .findOne({ _id: userId })
  if (!user) {
    return c.json({ error: 'Account not found' }, 401)
  }

  c.set('user', toPublicUser(user))
  c.set('sessionId', sessionId)
  await next()
}
