import { createHmac, timingSafeEqual } from 'node:crypto'
import { env } from '../config/env.js'

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DEFAULT_EXPIRES_IN_SECONDS = 30 * 24 * 60 * 60

function encodeSegment(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url')
}

function decodeSegment(segment) {
  try {
    return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'))
  } catch {
    return null
  }
}

export function parseDurationSeconds(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.floor(value)
  }

  if (typeof value !== 'string') return DEFAULT_EXPIRES_IN_SECONDS

  const trimmed = value.trim()
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed)
    return seconds > 0 ? seconds : DEFAULT_EXPIRES_IN_SECONDS
  }

  const match = trimmed.match(/^(\d+)\s*([smhd])$/i)
  if (!match) return DEFAULT_EXPIRES_IN_SECONDS

  const amount = Number(match[1])
  const multipliers = { s: 1, m: 60, h: 3600, d: 86400 }
  const seconds = amount * multipliers[match[2].toLowerCase()]
  return seconds > 0 ? seconds : DEFAULT_EXPIRES_IN_SECONDS
}

export function signToken(user) {
  if (!env.jwtSecret) {
    throw new Error('JWT_SECRET não configurada')
  }

  const now = Math.floor(Date.now() / 1000)
  const header = encodeSegment({ alg: 'HS256', typ: 'JWT' })
  const payload = encodeSegment({
    sub: user.id,
    email: user.email ?? null,
    name: user.name ?? null,
    iat: now,
    exp: now + parseDurationSeconds(env.jwtExpiresIn),
  })
  const signature = createHmac('sha256', env.jwtSecret)
    .update(`${header}.${payload}`)
    .digest('base64url')

  return `${header}.${payload}.${signature}`
}

export function verifyToken(token) {
  if (!env.jwtSecret || typeof token !== 'string') return null

  const parts = token.split('.')
  if (parts.length !== 3) return null

  const [headerSegment, payloadSegment, signatureSegment] = parts
  const header = decodeSegment(headerSegment)
  const payload = decodeSegment(payloadSegment)
  if (!header || !payload || header.alg !== 'HS256') return null

  const expected = createHmac('sha256', env.jwtSecret)
    .update(`${headerSegment}.${payloadSegment}`)
    .digest()
  const actual = Buffer.from(signatureSegment, 'base64url')

  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return null
  }

  const now = Math.floor(Date.now() / 1000)
  if (typeof payload.exp !== 'number' || payload.exp <= now) return null
  if (typeof payload.sub !== 'string' || !UUID_PATTERN.test(payload.sub)) {
    return null
  }

  return payload
}
