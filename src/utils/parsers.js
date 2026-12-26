const MAX_NAME_LENGTH = 200
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function pickDefined(...values) {
  return values.find((value) => value !== undefined)
}

export function parseOptionalInt(value) {
  if (value === undefined || value === null) return { valid: true, value: null }
  if (
    typeof value === 'boolean' ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    return { valid: false, value: null }
  }
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 0) {
    return { valid: false, value: null }
  }
  return { valid: true, value: parsed }
}

export function parseOptionalBoolean(value) {
  if (value === undefined || value === null) return { valid: true, value: null }
  if (typeof value === 'boolean') return { valid: true, value }
  if (value === 'true' || value === '1') return { valid: true, value: true }
  if (value === 'false' || value === '0') return { valid: true, value: false }
  return { valid: false, value: null }
}

// Converte um valor opcional em inteiro não-negativo.
// Retorna { valid: true, value: null } quando o campo não foi enviado.
export function toNonNegativeInt(value) {
  return parseOptionalInt(value)
}

// Converte um valor opcional em número não-negativo (ex.: carga em kg).
export function toNonNegativeNumber(value) {
  if (value === undefined || value === null) return { valid: true, value: null }
  if (
    typeof value === 'boolean' ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    return { valid: false, value: null }
  }
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { valid: false, value: null }
  }
  return { valid: true, value: parsed }
}

export function parseName(value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > MAX_NAME_LENGTH) return null
  return trimmed
}

export function parseOptionalText(value, maxLength = 500) {
  if (value === undefined || value === null) return { valid: true, value: null }
  if (typeof value !== 'string') return { valid: false, value: null }
  const trimmed = value.trim()
  if (trimmed.length > maxLength) return { valid: false, value: null }
  return { valid: true, value: trimmed === '' ? null : trimmed }
}

export function parseCompletedAt(value) {
  if (value === undefined || value === null) return { valid: true, value: null }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return { valid: false, value: null }
  return { valid: true, value: date }
}

export function parseClientId(value) {
  if (value === undefined || value === null) return { valid: true, value: null }
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
    return { valid: false, value: null }
  }
  return { valid: true, value }
}
