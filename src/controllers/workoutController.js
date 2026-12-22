import { pool } from '../config/db.js'

// Converte um valor opcional em inteiro não-negativo.
// Retorna { valid: true, value: null } quando o campo não foi enviado.
function toNonNegativeInt(value) {
  if (value === undefined || value === null) return { valid: true, value: null }
  if (typeof value === 'boolean' || (typeof value === 'string' && value.trim() === '')) {
    return { valid: false, value: null }
  }
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 0) return { valid: false, value: null }
  return { valid: true, value: parsed }
}

// Converte um valor opcional em número não-negativo (ex.: carga em kg).
function toNonNegativeNumber(value) {
  if (value === undefined || value === null) return { valid: true, value: null }
  if (typeof value === 'boolean' || (typeof value === 'string' && value.trim() === '')) {
    return { valid: false, value: null }
  }
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < 0) return { valid: false, value: null }
  return { valid: true, value: parsed }
}

export async function getState(req, res) {
  try {
    const result = await pool.query(
      'SELECT current_week, last_workout FROM app_state WHERE id = 1'
    )
    const state = result.rows[0] || { current_week: 1, last_workout: null }
    return res.json(state)
  } catch (error) {
    console.error('Erro ao buscar estado do ciclo:', error)
    return res.status(500).json({ error: 'Erro interno ao buscar estado' })
  }
}

export async function updateWeek(req, res) {
  const { week } = req.body
  const weekNumber = Number(week)

  if (!Number.isInteger(weekNumber) || weekNumber < 1 || weekNumber > 12) {
    return res.status(400).json({
      error: 'A semana deve ser um número inteiro entre 1 e 12',
    })
  }

  try {
    const result = await pool.query(
      'UPDATE app_state SET current_week = $1 WHERE id = 1 RETURNING current_week, last_workout',
      [weekNumber]
    )
    return res.json(result.rows[0])
  } catch (error) {
    console.error('Erro ao atualizar semana:', error)
    return res.status(500).json({ error: 'Erro interno ao atualizar semana' })
  }
}

export async function getWorkouts(req, res) {
  const limit = Math.min(Math.max(Number(req.query.limit) || 30, 1), 100)

  try {
    const result = await pool.query(
      'SELECT id, workout_type, week_number, total_sets, duration_seconds, completed_at FROM workout_sessions ORDER BY id DESC LIMIT $1',
      [limit]
    )
    return res.json(result.rows)
  } catch (error) {
    console.error('Erro ao listar treinos:', error)
    return res.status(500).json({ error: 'Erro interno ao listar treinos' })
  }
}

export async function getWorkoutById(req, res) {
  const id = Number(req.params.id)

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'ID inválido' })
  }

  try {
    const sessionResult = await pool.query(
      `SELECT id, workout_type, week_number, total_sets, duration_seconds, completed_at, client_id
       FROM workout_sessions
       WHERE id = $1`,
      [id]
    )

    if (sessionResult.rowCount === 0) {
      return res.status(404).json({ error: 'Treino não encontrado' })
    }

    const setLogsResult = await pool.query(
      `SELECT id, exercise_id, set_number, weight_kg::double precision AS weight_kg, reps, duration_seconds
       FROM set_logs
       WHERE session_id = $1
       ORDER BY id`,
      [id]
    )

    return res.json({
      ...sessionResult.rows[0],
      set_logs: setLogsResult.rows,
    })
  } catch (error) {
    console.error('Erro ao buscar treino:', error)
    return res.status(500).json({ error: 'Erro interno ao buscar treino' })
  }
}

export async function createWorkout(req, res) {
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
  } = req.body

  if (!['A', 'B'].includes(workoutType)) {
    return res.status(400).json({ error: 'workoutType deve ser A ou B' })
  }

  const week = Number(weekNumber)
  if (!Number.isInteger(week) || week < 1 || week > 12) {
    return res.status(400).json({ error: 'weekNumber deve estar entre 1 e 12' })
  }

  if (
    completedSetsMap !== undefined &&
    completedSetsMap !== null &&
    (typeof completedSetsMap !== 'object' || Array.isArray(completedSetsMap))
  ) {
    return res.status(400).json({ error: 'completedSetsMap deve ser um objeto' })
  }

  if (
    setDetails !== undefined &&
    setDetails !== null &&
    !Array.isArray(setDetails)
  ) {
    return res.status(400).json({ error: 'setDetails deve ser um array' })
  }

  const hasSetsMap =
    completedSetsMap && Object.keys(completedSetsMap).length > 0
  const hasSetDetails = Array.isArray(setDetails) && setDetails.length > 0

  if (!hasSetsMap && !hasSetDetails) {
    return res.status(400).json({
      error: 'Envie completedSetsMap ou setDetails com pelo menos uma série',
    })
  }

  const duration = toNonNegativeInt(durationSeconds ?? duration_seconds)
  if (!duration.valid) {
    return res.status(400).json({
      error: 'durationSeconds deve ser um inteiro não-negativo',
    })
  }

  const rawCompletedAt = completedAt ?? completed_at
  let completedAtDate = null

  if (rawCompletedAt !== undefined && rawCompletedAt !== null) {
    completedAtDate = new Date(rawCompletedAt)
    if (Number.isNaN(completedAtDate.getTime())) {
      return res.status(400).json({ error: 'completedAt inválido' })
    }
  }

  const clientIdValue = clientId ?? client_id ?? null

  if (clientIdValue !== null) {
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    if (typeof clientIdValue !== 'string' || !uuidPattern.test(clientIdValue)) {
      return res.status(400).json({ error: 'clientId deve ser um UUID válido' })
    }
  }

  // Uma entrada por exerciseId + setNumber, para não duplicar séries
  // quando o cliente envia completedSetsMap e setDetails juntos.
  const setMap = new Map()

  for (const [exerciseId, setNumbers] of Object.entries(completedSetsMap || {})) {
    if (!Array.isArray(setNumbers)) continue
    for (const setNumber of setNumbers) {
      const normalizedSetNumber = Number(setNumber)
      if (!Number.isInteger(normalizedSetNumber) || normalizedSetNumber <= 0) {
        return res.status(400).json({
          error: 'setNumber deve ser um inteiro positivo',
        })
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
        return res.status(400).json({
          error: 'Cada item de setDetails deve ser um objeto',
        })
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
        return res.status(400).json({
          error: 'exerciseId é obrigatório em setDetails',
        })
      }

      const normalizedSetNumber = Number(setNumber)
      if (!Number.isInteger(normalizedSetNumber) || normalizedSetNumber <= 0) {
        return res.status(400).json({
          error: 'setNumber deve ser um inteiro positivo',
        })
      }

      const weight = toNonNegativeNumber(weightKg ?? weight_kg)
      if (!weight.valid) {
        return res.status(400).json({
          error: 'weightKg deve ser um número não-negativo',
        })
      }

      const repsValue = toNonNegativeInt(reps)
      if (!repsValue.valid) {
        return res.status(400).json({
          error: 'reps deve ser um inteiro não-negativo',
        })
      }

      const setDuration = toNonNegativeInt(
        setDurationSeconds ?? setDuration_seconds
      )
      if (!setDuration.valid) {
        return res.status(400).json({
          error: 'durationSeconds deve ser um inteiro não-negativo',
        })
      }

      const key = `${exerciseId}:${normalizedSetNumber}`
      const existing = setMap.get(key)

      setMap.set(key, {
        exerciseId,
        setNumber: normalizedSetNumber,
        weightKg: weight.value ?? existing?.weightKg ?? null,
        reps: repsValue.value ?? existing?.reps ?? null,
        durationSeconds:
          setDuration.value ?? existing?.durationSeconds ?? null,
      })
    }
  }

  const setEntries = [...setMap.values()]
  const totalSets = setEntries.length

  if (totalSets === 0) {
    return res.status(400).json({
      error: 'É necessário enviar pelo menos uma série concluída',
    })
  }

  let client = null

  try {
    client = await pool.connect()
    await client.query('BEGIN')

    const sessionResult = await client.query(
      `INSERT INTO workout_sessions (workout_type, week_number, total_sets, duration_seconds, completed_at, client_id)
       VALUES ($1, $2, $3, $4, COALESCE($5::timestamptz, NOW()), $6)
       ON CONFLICT (client_id) DO NOTHING
       RETURNING id, workout_type, week_number, total_sets, duration_seconds, completed_at, client_id`,
      [
        workoutType,
        week,
        totalSets,
        duration.value,
        completedAtDate,
        clientIdValue,
      ]
    )

    const session = sessionResult.rows[0]

    if (!session) {
      // Reenvio do mesmo client_id: retorna a sessão existente sem duplicar set_logs.
      const existingResult = await client.query(
        `SELECT id, workout_type, week_number, total_sets, duration_seconds, completed_at, client_id
         FROM workout_sessions
         WHERE client_id = $1`,
        [clientIdValue]
      )
      await client.query('ROLLBACK')
      return res.status(200).json(existingResult.rows[0])
    }

    for (const entry of setEntries) {
      await client.query(
        `INSERT INTO set_logs (session_id, exercise_id, set_number, weight_kg, reps, duration_seconds)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          session.id,
          entry.exerciseId,
          entry.setNumber,
          entry.weightKg,
          entry.reps,
          entry.durationSeconds,
        ]
      )
    }

    // Só sobrescreve o estado do ciclo se esta for a sessão mais recente.
    await client.query(
      `UPDATE app_state
       SET last_workout = $1, current_week = $2
       WHERE id = 1
         AND $3::timestamptz >= COALESCE(
           (SELECT MAX(completed_at) FROM workout_sessions WHERE id <> $4),
           '-infinity'::timestamptz
         )`,
      [workoutType, week, session.completed_at, session.id]
    )

    await client.query('COMMIT')
    return res.status(201).json(session)
  } catch (error) {
    if (client) {
      await client.query('ROLLBACK')
    }
    console.error('Erro ao salvar sessão de treino:', error)
    return res.status(500).json({ error: 'Erro interno ao salvar treino' })
  } finally {
    if (client) client.release()
  }
}

export async function resetWorkouts(req, res) {
  let client = null

  try {
    client = await pool.connect()
    await client.query('BEGIN')

    await client.query(
      'TRUNCATE TABLE set_logs, workout_sessions RESTART IDENTITY CASCADE'
    )
    await client.query(
      'UPDATE app_state SET current_week = 1, last_workout = NULL WHERE id = 1'
    )

    await client.query('COMMIT')
    return res.status(204).send()
  } catch (error) {
    if (client) {
      await client.query('ROLLBACK')
    }
    console.error('Erro ao resetar treinos:', error)
    return res.status(500).json({ error: 'Erro interno ao resetar treinos' })
  } finally {
    if (client) client.release()
  }
}

export async function deleteWorkout(req, res) {
  const id = Number(req.params.id)

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'ID inválido' })
  }

  try {
    const result = await pool.query(
      'DELETE FROM workout_sessions WHERE id = $1 RETURNING id',
      [id]
    )

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Treino não encontrado' })
    }

    return res.status(204).send()
  } catch (error) {
    console.error('Erro ao deletar treino:', error)
    return res.status(500).json({ error: 'Erro interno ao deletar treino' })
  }
}

export async function getLastExerciseLog(req, res) {
  const exerciseId = String(req.params.exerciseId || '').trim()

  if (!exerciseId) {
    return res.status(400).json({ error: 'exerciseId é obrigatório' })
  }

  try {
    const result = await pool.query(
      `SELECT sl.id,
              sl.session_id,
              sl.exercise_id,
              sl.set_number,
              sl.weight_kg::double precision AS weight_kg,
              sl.reps,
              sl.duration_seconds,
              ws.completed_at,
              ws.week_number
       FROM set_logs sl
       JOIN workout_sessions ws ON ws.id = sl.session_id
       WHERE sl.exercise_id = $1
       ORDER BY ws.completed_at DESC, sl.id DESC
       LIMIT 1`,
      [exerciseId]
    )

    if (result.rowCount === 0) {
      return res
        .status(404)
        .json({ error: 'Nenhum registro encontrado para este exercício' })
    }

    return res.json(result.rows[0])
  } catch (error) {
    console.error('Erro ao buscar último registro do exercício:', error)
    return res
      .status(500)
      .json({ error: 'Erro interno ao buscar último registro do exercício' })
  }
}