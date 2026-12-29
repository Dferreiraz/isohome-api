import { randomUUID } from 'node:crypto'
import { parseIncludeArchived } from '../utils/exerciseValidation.js'
import {
  normalizeRoutineId,
  parseCreateRoutinePayload,
  parseRoutineExercisesPayload,
  parseUpdateRoutinePayload,
} from '../utils/routineValidation.js'
import {
  archiveRoutine,
  createRoutine as createRoutineRecord,
  findRoutineById,
  listRoutines,
  replaceRoutineExercises as replaceRoutineExercisesRecord,
  updateRoutine as updateRoutineRecord,
} from '../repositories/routineRepository.js'

function currentUserId(req) {
  return req.user?.id ?? null
}

export async function getRoutines(req, res, next) {
  const includeArchived = parseIncludeArchived(req.query)

  try {
    return res.json(
      await listRoutines({
        includeArchived,
        userId: currentUserId(req),
      }),
    )
  } catch (error) {
    return next(error)
  }
}

export async function getRoutineById(req, res, next) {
  const routineId = normalizeRoutineId(req.params.routineId)

  if (!routineId) {
    return res.status(400).json({ error: 'routineId inválido' })
  }

  try {
    const routine = await findRoutineById(routineId, currentUserId(req))

    if (!routine) {
      return res.status(404).json({ error: 'Rotina não encontrada' })
    }

    return res.json(routine)
  } catch (error) {
    return next(error)
  }
}

export async function createRoutine(req, res, next) {
  const parsed = parseCreateRoutinePayload(req.body)

  if (parsed.error) {
    return res.status(400).json({ error: parsed.error })
  }

  try {
    const result = await createRoutineRecord({
      ...parsed.value,
      id: parsed.value.id || randomUUID(),
      userId: currentUserId(req),
    })

    if (result.status === 'missing') {
      return res.status(400).json({
        error: 'Exercícios inexistentes',
        missing: result.missing,
      })
    }

    if (result.status === 'conflict') {
      return res.status(409).json({ error: 'Já existe uma rotina com este id' })
    }

    return res.status(201).json(result.routine)
  } catch (error) {
    return next(error)
  }
}

export async function updateRoutine(req, res, next) {
  const routineId = normalizeRoutineId(req.params.routineId)

  if (!routineId) {
    return res.status(400).json({ error: 'routineId inválido' })
  }

  const parsed = parseUpdateRoutinePayload(req.body)

  if (parsed.error) {
    return res.status(400).json({ error: parsed.error })
  }

  try {
    const routine = await updateRoutineRecord(
      routineId,
      parsed.value,
      currentUserId(req),
    )

    if (!routine) {
      return res.status(404).json({ error: 'Rotina não encontrada' })
    }

    return res.json(routine)
  } catch (error) {
    return next(error)
  }
}

export async function deleteRoutine(req, res, next) {
  const routineId = normalizeRoutineId(req.params.routineId)

  if (!routineId) {
    return res.status(400).json({ error: 'routineId inválido' })
  }

  try {
    const archived = await archiveRoutine(routineId, currentUserId(req))

    if (!archived) {
      return res.status(404).json({ error: 'Rotina não encontrada' })
    }

    return res.status(204).send()
  } catch (error) {
    return next(error)
  }
}

export async function replaceRoutineExercises(req, res, next) {
  const routineId = normalizeRoutineId(req.params.routineId)

  if (!routineId) {
    return res.status(400).json({ error: 'routineId inválido' })
  }

  const parsed = parseRoutineExercisesPayload(req.body)

  if (parsed.error) {
    return res.status(400).json({ error: parsed.error })
  }

  try {
    const result = await replaceRoutineExercisesRecord(
      routineId,
      parsed.value,
      currentUserId(req),
    )

    if (result.status === 'not_found') {
      return res.status(404).json({ error: 'Rotina não encontrada' })
    }

    if (result.status === 'missing') {
      return res.status(400).json({
        error: 'Exercícios inexistentes',
        missing: result.missing,
      })
    }

    return res.json(result.routine)
  } catch (error) {
    return next(error)
  }
}
