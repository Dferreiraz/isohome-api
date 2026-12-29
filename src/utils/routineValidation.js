import {
  parseName,
  parseOptionalBoolean,
  parseOptionalInt,
  parseOptionalText,
  pickDefined,
} from './parsers.js'
import { normalizeExerciseId } from './exerciseValidation.js'

const ROUTINE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/

export function normalizeRoutineId(value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!ROUTINE_ID_PATTERN.test(trimmed)) return null
  return trimmed
}

export function parseRoutineExercises(value) {
  if (!Array.isArray(value)) {
    return { error: 'exercises deve ser um array' }
  }

  const entries = []
  const seen = new Set()

  for (let index = 0; index < value.length; index += 1) {
    const item = value[index]
    let raw

    if (typeof item === 'string') {
      raw = { exerciseId: item }
    } else if (item && typeof item === 'object' && !Array.isArray(item)) {
      raw = item
    } else {
      return {
        error: 'Cada item de exercises deve ser um id ou um objeto',
      }
    }

    const exerciseId = normalizeExerciseId(
      pickDefined(raw.exerciseId, raw.exercise_id),
    )
    if (!exerciseId) {
      return { error: 'exerciseId inválido em exercises' }
    }

    if (seen.has(exerciseId)) {
      return {
        error: `exerciseId duplicado em exercises: ${exerciseId}`,
      }
    }
    seen.add(exerciseId)

    const sets = parseOptionalInt(raw.sets)
    if (!sets.valid) {
      return { error: 'sets deve ser um inteiro não-negativo' }
    }

    const repsOrTime = parseOptionalText(
      pickDefined(raw.repsOrTime, raw.reps_or_time),
      100,
    )
    if (!repsOrTime.valid) {
      return { error: 'repsOrTime inválido' }
    }

    const sortOrder = parseOptionalInt(
      pickDefined(raw.sortOrder, raw.sort_order),
    )
    if (!sortOrder.valid) {
      return { error: 'sortOrder deve ser um inteiro não-negativo' }
    }

    entries.push({
      exercise_id: exerciseId,
      sort_order: sortOrder.value ?? index,
      sets: sets.value,
      reps_or_time: repsOrTime.value,
    })
  }

  return { value: entries }
}

export function parseCreateRoutinePayload(body = {}) {
  let id = null
  if (
    body.id !== undefined &&
    body.id !== null &&
    !(typeof body.id === 'string' && body.id.trim() === '')
  ) {
    id = normalizeRoutineId(body.id)
    if (!id) return { error: 'id inválido' }
  }

  const name = parseName(body.name)
  if (!name) return { error: 'name é obrigatório' }

  const description = parseOptionalText(body.description, 2000)
  if (!description.valid) return { error: 'description inválido' }

  const sortOrder = parseOptionalInt(
    pickDefined(body.sortOrder, body.sort_order),
  )
  if (!sortOrder.valid) {
    return { error: 'sortOrder deve ser um inteiro não-negativo' }
  }

  const isArchived = parseOptionalBoolean(
    pickDefined(body.isArchived, body.is_archived),
  )
  if (!isArchived.valid) return { error: 'isArchived deve ser booleano' }

  let exercises = []
  if (body.exercises !== undefined && body.exercises !== null) {
    const parsedExercises = parseRoutineExercises(body.exercises)
    if (parsedExercises.error) return { error: parsedExercises.error }
    exercises = parsedExercises.value
  }

  return {
    value: {
      id,
      name,
      description: description.value,
      sortOrder: sortOrder.value ?? 0,
      isArchived: isArchived.value ?? false,
      exercises,
    },
  }
}

export function parseUpdateRoutinePayload(body = {}) {
  const updates = {}

  if (body.name !== undefined) {
    const name = parseName(body.name)
    if (!name) return { error: 'name inválido' }
    updates.name = name
  }

  if (body.description !== undefined) {
    const description = parseOptionalText(body.description, 2000)
    if (!description.valid) return { error: 'description inválido' }
    updates.description = description.value
  }

  const rawSortOrder = pickDefined(body.sortOrder, body.sort_order)
  if (rawSortOrder !== undefined) {
    const sortOrder = parseOptionalInt(rawSortOrder)
    if (!sortOrder.valid) {
      return { error: 'sortOrder deve ser um inteiro não-negativo' }
    }
    updates.sort_order = sortOrder.value
  }

  const rawIsArchived = pickDefined(body.isArchived, body.is_archived)
  if (rawIsArchived !== undefined && rawIsArchived !== null) {
    const isArchived = parseOptionalBoolean(rawIsArchived)
    if (!isArchived.valid) {
      return { error: 'isArchived deve ser booleano' }
    }
    updates.is_archived = isArchived.value
  }

  if (Object.keys(updates).length === 0) {
    return { error: 'Nenhum campo válido para atualizar' }
  }

  return { value: updates }
}

export function parseRoutineExercisesPayload(body = {}) {
  if (body.exercises === undefined) {
    return { error: 'exercises é obrigatório e deve ser um array' }
  }

  const parsed = parseRoutineExercises(body.exercises)
  if (parsed.error) return { error: parsed.error }
  return { value: parsed.value }
}
