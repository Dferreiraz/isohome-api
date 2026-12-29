import { verifyToken } from '../utils/jwt.js'

function extractBearerToken(header) {
  if (typeof header !== 'string') return null
  const match = header.match(/^Bearer\s+(.+)$/i)
  if (!match) return null
  const token = match[1].trim()
  return token || null
}

function resolveUser(req) {
  const token = extractBearerToken(req.headers.authorization)
  const payload = token ? verifyToken(token) : null

  return payload
    ? {
        id: payload.sub,
        email: payload.email ?? null,
        name: payload.name ?? null,
      }
    : null
}

export function optionalAuth(req, _res, next) {
  req.user = resolveUser(req)
  return next()
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    req.user = resolveUser(req)
  }

  if (!req.user) {
    return res
      .status(401)
      .json({ error: 'Token de autenticação ausente ou inválido' })
  }

  return next()
}
