import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { env } from '../src/config/env.js'
import {
  parseDurationSeconds,
  signToken,
  verifyToken,
} from '../src/utils/jwt.js'
import { hashPassword, verifyPassword } from '../src/utils/password.js'

const USER_ID = '123e4567-e89b-12d3-a456-426614174000'

env.jwtSecret = 'test-secret-com-pelo-menos-32-caracteres'
env.jwtExpiresIn = '30d'

test('parseDurationSeconds aceita segundos e sufixos s/m/h/d', () => {
  assert.equal(parseDurationSeconds('45s'), 45)
  assert.equal(parseDurationSeconds('15m'), 900)
  assert.equal(parseDurationSeconds('2h'), 7200)
  assert.equal(parseDurationSeconds('30d'), 2592000)
  assert.equal(parseDurationSeconds(120), 120)
  assert.equal(parseDurationSeconds('600'), 600)
  assert.equal(parseDurationSeconds('invalido'), 2592000)
  assert.equal(parseDurationSeconds(null), 2592000)
})

test('hashPassword gera hash scrypt e verifyPassword compara com segurança', async () => {
  const hash = await hashPassword('secret123')

  assert.match(hash, /^scrypt\$[0-9a-f]+\$[0-9a-f]+$/)
  assert.notEqual(hash, 'secret123')
  assert.equal(await verifyPassword('secret123', hash), true)
  assert.equal(await verifyPassword('errada', hash), false)
  assert.equal(await verifyPassword('secret123', 'formato-invalido'), false)
  assert.equal(await verifyPassword('secret123', 'scrypt$zz$zz'), false)
  assert.equal(await verifyPassword(null, hash), false)
})

test('signToken e verifyToken fazem round-trip e rejeitam tokens inválidos', () => {
  const token = signToken({
    id: USER_ID,
    email: 'alice@example.com',
    name: 'Alice',
  })
  const payload = verifyToken(token)

  assert.equal(payload.sub, USER_ID)
  assert.equal(payload.email, 'alice@example.com')
  assert.equal(payload.name, 'Alice')
  assert.equal(verifyToken(`${token}x`), null)
  assert.equal(verifyToken('a.b.c'), null)
  assert.equal(verifyToken(null), null)

  const [headerSegment, payloadSegment, signatureSegment] = token.split('.')
  const tamperedPayload = `${payloadSegment.slice(0, -1)}${
    payloadSegment.endsWith('A') ? 'B' : 'A'
  }`
  const tampered = `${headerSegment}.${tamperedPayload}.${signatureSegment}`
  assert.equal(verifyToken(tampered), null)
})

test('verifyToken rejeita token expirado e payload sem UUID válido', () => {
  const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const makeToken = (sub, exp) => {
    const header = encode({ alg: 'HS256', typ: 'JWT' })
    const payload = encode({
      sub,
      email: 'alice@example.com',
      name: 'Alice',
      iat: now - 100,
      exp,
    })
    const signature = createHmac('sha256', env.jwtSecret)
      .update(`${header}.${payload}`)
      .digest('base64url')
    return `${header}.${payload}.${signature}`
  }

  assert.equal(verifyToken(makeToken(USER_ID, now - 10)), null)
  assert.equal(verifyToken(makeToken('nao-e-uuid', now + 60)), null)

  const validExpiredFuture = makeToken(USER_ID, now + 60)
  assert.equal(verifyToken(validExpiredFuture).sub, USER_ID)
})
