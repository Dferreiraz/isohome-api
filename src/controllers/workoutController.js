import {
  parseCreateWorkoutPayload,
  parseWeekNumber,
} from '../utils/workoutValidation.js'
import {
  getAppState,
  updateCurrentWeek,
  listWorkouts,
  findWorkoutById,
  listSetLogsBySessionId,
  saveWorkoutSession,
  resetWorkouts as resetWorkoutData,
  deleteWorkoutById,
  findLastExerciseLog,
} from '../repositories/workoutRepository.js'

export async function getState(req, res, next) {
  try {
    const state = await getAppState()
    return res.json(state || { current_week: 1, last_workout: null })
  } catch (error) {
    return next(error)
  }
}

export async function updateWeek(req, res, next) {
  const weekNumber = parseWeekNumber(req.body.week)

  if (weekNumber === null) {
    return res.status(400).json({
      error: 'A semana deve ser um número inteiro entre 1 e 12',
    })
  }

  try {
    return res.json(await updateCurrentWeek(weekNumber))
  } catch (error) {
    return next(error)
  }
}

export async function getWorkouts(req, res, next) {
  const limit = Math.min(Math.max(Number(req.query.limit) || 30, 1), 100)

  try {
    return res.json(await listWorkouts(limit, req.user?.id ?? null))
  } catch (error) {
    return next(error)
  }
}

export async function getWorkoutById(req, res, next) {
  const id = Number(req.params.id)

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'ID inválido' })
  }

  try {
    const session = await findWorkoutById(id, req.user?.id ?? null)

    if (!session) {
      return res.status(404).json({ error: 'Treino não encontrado' })
    }

    const setLogs = await listSetLogsBySessionId(id)
    return res.json({ ...session, set_logs: setLogs })
  } catch (error) {
    return next(error)
  }
}

export async function createWorkout(req, res, next) {
  const parsed = parseCreateWorkoutPayload(req.body)

  if (parsed.error) {
    return res.status(400).json({ error: parsed.error })
  }

  try {
    const result = await saveWorkoutSession({
      ...parsed.value,
      userId: req.user?.id ?? null,
    })

    if (!result.created) {
      return res.status(200).json(result.session)
    }

    return res.status(201).json(result.session)
  } catch (error) {
    return next(error)
  }
}

export async function resetWorkouts(req, res, next) {
  try {
    await resetWorkoutData()
    return res.status(204).send()
  } catch (error) {
    return next(error)
  }
}

export async function deleteWorkout(req, res, next) {
  const id = Number(req.params.id)

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'ID inválido' })
  }

  try {
    const deleted = await deleteWorkoutById(id, req.user?.id ?? null)

    if (!deleted) {
      return res.status(404).json({ error: 'Treino não encontrado' })
    }

    return res.status(204).send()
  } catch (error) {
    return next(error)
  }
}

export async function getLastExerciseLog(req, res, next) {
  const exerciseId = String(req.params.exerciseId || '').trim()

  if (!exerciseId) {
    return res.status(400).json({ error: 'exerciseId é obrigatório' })
  }

  try {
    const log = await findLastExerciseLog(exerciseId, req.user?.id ?? null)

    if (!log) {
      return res
        .status(404)
        .json({ error: 'Nenhum registro encontrado para este exercício' })
    }

    return res.json(log)
  } catch (error) {
    return next(error)
  }
}
