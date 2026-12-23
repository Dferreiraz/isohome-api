const EXERCISE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/
const MAX_NAME_LENGTH = 200
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function pickDefined(...values) {
  return values.find((value) => value !== undefined)
}

export function normalizeExerciseId(value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!EXERCISE_ID_PATTERN.test(trimmed)) return null
  return trimmed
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

// Converte um valor opcional em inteiro não-negativo.
// Retorna { valid: true, value: null } quando o campo não foi enviado.
export function toNonNegativeInt(value) {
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

export function parseWeekNumber(value) {
  const week = Number(value)
  if (!Number.isInteger(week) || week < 1 || week > 12) return null
  return week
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

function buildSetEntries(completedSetsMap, setDetails) {
  // Uma entrada por exerciseId + setNumber, para não duplicar séries
  // quando o cliente envia completedSetsMap e setDetails juntos.
  const setMap = new Map()

  for (const [exerciseId, setNumbers] of Object.entries(
    completedSetsMap || {},
  )) {
    if (!Array.isArray(setNumbers)) continue
    for (const setNumber of setNumbers) {
      const normalizedSetNumber = Number(setNumber)
      if (!Number.isInteger(normalizedSetNumber) || normalizedSetNumber <= 0) {
        return { error: 'setNumber deve ser um inteiro positivo' }
      }
      setMap.set(`${exerciseId}:${normalizedSetNumber}`, {
        exerciseId,
        setNumber: normalizedSetNumber,
        weightKg: null,
        reps: null,
        durationSeconds: null,
      })
    }
  }

  if (Array.isArray(setDetails)) {
    for (const detail of setDetails) {
      if (!detail || typeof detail !== 'object' || Array.isArray(detail)) {
        return { error: 'Cada item de setDetails deve ser um objeto' }
      }

      const {
        exerciseId,
        setNumber,
        weightKg,
        weight_kg,
        reps,
        durationSeconds: setDurationSeconds,
        duration_seconds: setDuration_seconds,
      } = detail

      if (typeof exerciseId !== 'string' || exerciseId.trim() === '') {
        return { error: 'exerciseId é obrigatório em setDetails' }
      }

      const normalizedSetNumber = Number(setNumber)
      if (!Number.isInteger(normalizedSetNumber) || normalizedSetNumber <= 0) {
        return { error: 'setNumber deve ser um inteiro positivo' }
      }

      const weight = toNonNegativeNumber(weightKg ?? weight_kg)
      if (!weight.valid) {
        return { error: 'weightKg deve ser um número não-negativo' }
      }

      const repsValue = toNonNegativeInt(reps)
      if (!repsValue.valid) {
        return { error: 'reps deve ser um inteiro não-negativo' }
      }

      const setDuration = toNonNegativeInt(
        setDurationSeconds ?? setDuration_seconds,
      )
      if (!setDuration.valid) {
        return { error: 'durationSeconds deve ser um inteiro não-negativo' }
      }

      const key = `${exerciseId}:${normalizedSetNumber}`
      const existing = setMap.get(key)

      setMap.set(key, {
        exerciseId,
        setNumber: normalizedSetNumber,
        weightKg: weight.value ?? existing?.weightKg ?? null,
        reps: repsValue.value ?? existing?.reps ?? null,
        durationSeconds: setDuration.value ?? existing?.durationSeconds ?? null,
      })
    }
  }

  return { entries: [...setMap.values()] }
}

export function parseCreateWorkoutPayload(body = {}) {
  const {
    workoutType,
    weekNumber,
    completedSetsMap,
    setDetails,
    durationSeconds,
    duration_seconds,
    completedAt,
    completed_at,
    clientId,
    client_id,
  } = body

  if (!['A', 'B'].includes(workoutType)) {
    return { error: 'workoutType deve ser A ou B' }
  }

  const week = parseWeekNumber(weekNumber)
  if (week === null) {
    return { error: 'weekNumber deve estar entre 1 e 12' }
  }

  if (
    completedSetsMap !== undefined &&
    completedSetsMap !== null &&
    (typeof completedSetsMap !== 'object' || Array.isArray(completedSetsMap))
  ) {
    return { error: 'completedSetsMap deve ser um objeto' }
  }

  if (
    setDetails !== undefined &&
    setDetails !== null &&
    !Array.isArray(setDetails)
  ) {
    return { error: 'setDetails deve ser um array' }
  }

  const hasSetsMap =
    completedSetsMap && Object.keys(completedSetsMap).length > 0
  const hasSetDetails = Array.isArray(setDetails) && setDetails.length > 0

  if (!hasSetsMap && !hasSetDetails) {
    return {
      error: 'Envie completedSetsMap ou setDetails com pelo menos uma série',
    }
  }

  const duration = toNonNegativeInt(durationSeconds ?? duration_seconds)
  if (!duration.valid) {
    return { error: 'durationSeconds deve ser um inteiro não-negativo' }
  }

  const completedAtValue = parseCompletedAt(completedAt ?? completed_at)
  if (!completedAtValue.valid) {
    return { error: 'completedAt inválido' }
  }

  const clientIdValue = parseClientId(clientId ?? client_id ?? null)
  if (!clientIdValue.valid) {
    return { error: 'clientId deve ser um UUID válido' }
  }

  const sets = buildSetEntries(completedSetsMap, setDetails)
  if (sets.error) return { error: sets.error }

  if (sets.entries.length === 0) {
    return { error: 'É necessário enviar pelo menos uma série concluída' }
  }

  return {
    value: {
      workoutType,
      week,
      setEntries: sets.entries,
      totalSets: sets.entries.length,
      durationSeconds: duration.value,
      completedAt: completedAtValue.value,
      clientId: clientIdValue.value,
    },
  }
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
