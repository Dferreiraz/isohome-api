import {
  normalizeAlternativeIds,
  normalizeExerciseId,
  parseCreateExercisePayload,
  parseIncludeArchived,
  parseUpdateExercisePayload,
} from '../utils/exerciseValidation.js'
import { pickDefined } from '../utils/parsers.js'
import {
  archiveExercise,
  createExercise as createExerciseRecord,
  findExerciseById,
  listExercises,
  replaceAlternatives,
  updateExercise as updateExerciseRecord,
} from '../repositories/exerciseRepository.js'

export async function getExercises(req, res, next) {
  const includeArchived = parseIncludeArchived(req.query)

  try {
    return res.json(
      await listExercises({
        includeArchived,
        userId: req.user?.id ?? null,
      }),
    )
  } catch (error) {
    return next(error)
  }
}

export async function getExerciseById(req, res, next) {
  const exerciseId = normalizeExerciseId(req.params.exerciseId)

  if (!exerciseId) {
    return res.status(400).json({ error: 'exerciseId inválido' })
  }

  try {
    const exercise = await findExerciseById(exerciseId, req.user?.id ?? null)

    if (!exercise) {
      return res.status(404).json({ error: 'Exercício não encontrado' })
    }

    return res.json(exercise)
  } catch (error) {
    return next(error)
  }
}

export async function createExercise(req, res, next) {
  const parsed = parseCreateExercisePayload(req.body)

  if (parsed.error) {
    return res.status(400).json({ error: parsed.error })
  }

  try {
    const exercise = await createExerciseRecord(
      parsed.value,
      req.user?.id ?? null,
    )

    if (!exercise) {
      return res
        .status(409)
        .json({ error: 'Já existe um exercício com este id' })
    }

    return res.status(201).json(exercise)
  } catch (error) {
    return next(error)
  }
}

export async function updateExercise(req, res, next) {
  const exerciseId = normalizeExerciseId(req.params.exerciseId)

  if (!exerciseId) {
    return res.status(400).json({ error: 'exerciseId inválido' })
  }

  const parsed = parseUpdateExercisePayload(req.body)

  if (parsed.error) {
    return res.status(400).json({ error: parsed.error })
  }

  try {
    const exercise = await updateExerciseRecord(
      exerciseId,
      parsed.value,
      req.user?.id ?? null,
    )

    if (!exercise) {
      return res.status(404).json({ error: 'Exercício não encontrado' })
    }

    return res.json(exercise)
  } catch (error) {
    return next(error)
  }
}

export async function deleteExercise(req, res, next) {
  const exerciseId = normalizeExerciseId(req.params.exerciseId)

  if (!exerciseId) {
    return res.status(400).json({ error: 'exerciseId inválido' })
  }

  try {
    // Soft delete: preserva o histórico em set_logs (exercise_id é TEXT).
    const archived = await archiveExercise(exerciseId, req.user?.id ?? null)

    if (!archived) {
      return res.status(404).json({ error: 'Exercício não encontrado' })
    }

    return res.status(204).send()
  } catch (error) {
    return next(error)
  }
}

export async function replaceExerciseAlternatives(req, res, next) {
  const exerciseId = normalizeExerciseId(req.params.exerciseId)

  if (!exerciseId) {
    return res.status(400).json({ error: 'exerciseId inválido' })
  }

  const body = req.body || {}
  const normalized = normalizeAlternativeIds(
    pickDefined(body.alternativeIds, body.alternative_ids),
  )

  if (!normalized.valid) {
    return res.status(400).json({
      error: 'alternativeIds deve ser um array de ids válidos',
    })
  }

  if (normalized.ids.includes(exerciseId)) {
    return res.status(400).json({
      error: 'Um exercício não pode ser alternativa de si mesmo',
    })
  }

  try {
    const result = await replaceAlternatives(
      exerciseId,
      normalized.ids,
      req.user?.id ?? null,
    )

    if (result.status === 'not_found') {
      return res.status(404).json({ error: 'Exercício não encontrado' })
    }

    if (result.status === 'missing') {
      return res.status(400).json({
        error: 'Alternativas inexistentes',
        missing: result.missing,
      })
    }

    return res.json(result.exercise)
  } catch (error) {
    return next(error)
  }
}
