import { parseName } from './parsers.js'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MIN_PASSWORD_LENGTH = 6
const MAX_PASSWORD_LENGTH = 200

export function normalizeEmail(value) {
  if (typeof value !== 'string') return null
  const email = value.trim().toLowerCase()
  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) return null
  return email
}

export function parseRegisterPayload(body = {}) {
  const email = normalizeEmail(body.email)
  if (!email) return { error: 'email inválido' }

  if (typeof body.password !== 'string') {
    return { error: 'password é obrigatório' }
  }

  if (
    body.password.length < MIN_PASSWORD_LENGTH ||
    body.password.length > MAX_PASSWORD_LENGTH
  ) {
    return {
      error: `password deve ter entre ${MIN_PASSWORD_LENGTH} e ${MAX_PASSWORD_LENGTH} caracteres`,
    }
  }

  let name = null
  if (body.name !== undefined && body.name !== null) {
    name = parseName(body.name)
    if (!name) return { error: 'name inválido' }
  }

  return { value: { email, password: body.password, name } }
}

export function parseLoginPayload(body = {}) {
  const email = normalizeEmail(body.email)
  if (!email || typeof body.password !== 'string' || !body.password) {
    return { error: 'email e password são obrigatórios' }
  }

  return { value: { email, password: body.password } }
}
