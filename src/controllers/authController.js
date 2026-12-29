import { env } from '../config/env.js'
import {
  parseLoginPayload,
  parseRegisterPayload,
} from '../utils/authValidation.js'
import { signToken } from '../utils/jwt.js'
import { hashPassword, verifyPassword } from '../utils/password.js'
import { createUser, findUserByEmail } from '../repositories/userRepository.js'

function publicUser(row) {
  return {
    id: row.id,
    name: row.name ?? null,
    email: row.email,
    ...(row.created_at !== undefined ? { created_at: row.created_at } : {}),
    ...(row.updated_at !== undefined ? { updated_at: row.updated_at } : {}),
  }
}

function ensureJwtConfigured(res) {
  if (env.jwtSecret) return true
  res
    .status(503)
    .json({ error: 'Autenticação não configurada no servidor (JWT_SECRET)' })
  return false
}

export async function register(req, res, next) {
  const parsed = parseRegisterPayload(req.body)

  if (parsed.error) {
    return res.status(400).json({ error: parsed.error })
  }

  if (!ensureJwtConfigured(res)) return undefined

  try {
    const passwordHash = await hashPassword(parsed.value.password)
    const user = await createUser({
      name: parsed.value.name,
      email: parsed.value.email,
      passwordHash,
    })

    if (!user) {
      return res.status(409).json({ error: 'E-mail já cadastrado' })
    }

    const token = signToken(user)
    return res.status(201).json({ token, user: publicUser(user) })
  } catch (error) {
    return next(error)
  }
}

export async function login(req, res, next) {
  const parsed = parseLoginPayload(req.body)

  if (parsed.error) {
    return res.status(400).json({ error: parsed.error })
  }

  if (!ensureJwtConfigured(res)) return undefined

  try {
    const user = await findUserByEmail(parsed.value.email)
    const valid =
      user && (await verifyPassword(parsed.value.password, user.password_hash))

    if (!valid) {
      return res.status(401).json({ error: 'Credenciais inválidas' })
    }

    const token = signToken(user)
    return res.json({ token, user: publicUser(user) })
  } catch (error) {
    return next(error)
  }
}

export function me(req, res) {
  return res.json(req.user)
}
