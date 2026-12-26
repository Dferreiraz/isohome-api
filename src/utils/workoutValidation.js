import {
  parseClientId,
  parseCompletedAt,
  toNonNegativeInt,
  toNonNegativeNumber,
} from './parsers.js'

export function parseWeekNumber(value) {
  const week = Number(value)
  if (!Number.isInteger(week) || week < 1 || week > 12) return null
  return week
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
