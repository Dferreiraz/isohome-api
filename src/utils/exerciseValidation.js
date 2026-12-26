import {
  parseName,
  parseOptionalBoolean,
  parseOptionalInt,
  parseOptionalText,
  pickDefined,
} from './parsers.js'

const EXERCISE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/

export function normalizeExerciseId(value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!EXERCISE_ID_PATTERN.test(trimmed)) return null
  return trimmed
}

export function parseIncludeArchived(query) {
  const value = query?.includeArchived
  return value === 'true' || value === '1' || value === true
}

export function normalizeAlternativeIds(value) {
  if (!Array.isArray(value)) return { valid: false, ids: [] }

  const ids = []
  const seen = new Set()

  for (const item of value) {
    const id = normalizeExerciseId(item)
    if (!id) return { valid: false, ids: [] }
    if (!seen.has(id)) {
      seen.add(id)
      ids.push(id)
    }
  }

  return { valid: true, ids }
}

export function parseCreateExercisePayload(body = {}) {
  const id = normalizeExerciseId(body.id)
  if (!id) {
    return { error: 'id é obrigatório e deve ser um slug ou UUID válido' }
  }

  const name = parseName(body.name)
  if (!name) {
    return { error: 'name é obrigatório' }
  }

  const muscleGroup = parseOptionalText(
    pickDefined(body.muscleGroup, body.muscle_group),
    100,
  )
  if (!muscleGroup.valid) {
    return { error: 'muscleGroup inválido' }
  }

  const equipment = parseOptionalText(body.equipment, 100)
  if (!equipment.valid) {
    return { error: 'equipment inválido' }
  }

  const defaultSets = parseOptionalInt(
    pickDefined(body.defaultSets, body.default_sets),
  )
  if (!defaultSets.valid) {
    return { error: 'defaultSets deve ser um inteiro não-negativo' }
  }

  const defaultRepsOrTime = parseOptionalText(
    pickDefined(body.defaultRepsOrTime, body.default_reps_or_time),
    100,
  )
  if (!defaultRepsOrTime.valid) {
    return { error: 'defaultRepsOrTime inválido' }
  }

  const isIsometric = parseOptionalBoolean(
    pickDefined(body.isIsometric, body.is_isometric),
  )
  if (!isIsometric.valid) {
    return { error: 'isIsometric deve ser booleano' }
  }

  const isArchived = parseOptionalBoolean(
    pickDefined(body.isArchived, body.is_archived),
  )
  if (!isArchived.valid) {
    return { error: 'isArchived deve ser booleano' }
  }

  const notes = parseOptionalText(body.notes, 2000)
  if (!notes.valid) {
    return { error: 'notes inválido' }
  }

  return {
    value: {
      id,
      name,
      muscle_group: muscleGroup.value,
      equipment: equipment.value,
      default_sets: defaultSets.value,
      default_reps_or_time: defaultRepsOrTime.value,
      is_isometric: isIsometric.value,
      is_archived: isArchived.value,
      notes: notes.value,
    },
  }
}

export function parseUpdateExercisePayload(body = {}) {
  const updates = {}

  if (body.name !== undefined) {
    const name = parseName(body.name)
    if (!name) return { error: 'name inválido' }
    updates.name = name
  }

  const textFields = [
    {
      column: 'muscle_group',
      raw: pickDefined(body.muscleGroup, body.muscle_group),
      maxLength: 100,
    },
    { column: 'equipment', raw: body.equipment, maxLength: 100 },
    {
      column: 'default_reps_or_time',
      raw: pickDefined(body.defaultRepsOrTime, body.default_reps_or_time),
      maxLength: 100,
    },
    { column: 'notes', raw: body.notes, maxLength: 2000 },
  ]

  for (const field of textFields) {
    if (field.raw === undefined) continue
    const parsed = parseOptionalText(field.raw, field.maxLength)
    if (!parsed.valid) {
      return { error: `${field.column} inválido` }
    }
    updates[field.column] = parsed.value
  }

  const rawDefaultSets = pickDefined(body.defaultSets, body.default_sets)
  if (rawDefaultSets !== undefined) {
    const parsed = parseOptionalInt(rawDefaultSets)
    if (!parsed.valid) {
      return { error: 'defaultSets deve ser um inteiro não-negativo' }
    }
    updates.default_sets = parsed.value
  }

  const booleanFields = [
    {
      column: 'is_isometric',
      raw: pickDefined(body.isIsometric, body.is_isometric),
    },
    {
      column: 'is_archived',
      raw: pickDefined(body.isArchived, body.is_archived),
    },
  ]

  for (const field of booleanFields) {
    if (field.raw === undefined || field.raw === null) continue
    const parsed = parseOptionalBoolean(field.raw)
    if (!parsed.valid) {
      return { error: `${field.column} deve ser booleano` }
    }
    updates[field.column] = parsed.value
  }

  if (Object.keys(updates).length === 0) {
    return { error: 'Nenhum campo válido para atualizar' }
  }

  return { value: updates }
}
