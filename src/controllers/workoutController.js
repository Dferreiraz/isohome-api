import { pool } from '../config/db.js'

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
      'SELECT id, workout_type, week_number, total_sets, completed_at FROM workout_sessions ORDER BY id DESC LIMIT $1',
      [limit]
    )
    return res.json(result.rows)
  } catch (error) {
    console.error('Erro ao listar treinos:', error)
    return res.status(500).json({ error: 'Erro interno ao listar treinos' })
  }
}

export async function createWorkout(req, res) {
  const {
    workoutType,
    weekNumber,
    completedSetsMap,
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

  if (!completedSetsMap || typeof completedSetsMap !== 'object') {
    return res.status(400).json({
      error: 'completedSetsMap é obrigatório',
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

  const setEntries = []

  for (const [exerciseId, setNumbers] of Object.entries(completedSetsMap)) {
    if (!Array.isArray(setNumbers)) continue
    for (const setNumber of setNumbers) {
      const normalizedSetNumber = Number(setNumber)
      if (!Number.isInteger(normalizedSetNumber) || normalizedSetNumber <= 0) {
        return res.status(400).json({
          error: 'setNumber deve ser um inteiro positivo',
        })
      }
      setEntries.push([exerciseId, normalizedSetNumber])
    }
  }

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
      `INSERT INTO workout_sessions (workout_type, week_number, total_sets, completed_at, client_id)
       VALUES ($1, $2, $3, COALESCE($4::timestamptz, NOW()), $5)
       ON CONFLICT (client_id) DO NOTHING
       RETURNING id, workout_type, week_number, total_sets, completed_at, client_id`,
      [workoutType, week, totalSets, completedAtDate, clientIdValue]
    )

    const session = sessionResult.rows[0]

    if (!session) {
      // Reenvio do mesmo client_id: retorna a sessão existente sem duplicar set_logs.
      const existingResult = await client.query(
        `SELECT id, workout_type, week_number, total_sets, completed_at, client_id
         FROM workout_sessions
         WHERE client_id = $1`,
        [clientIdValue]
      )
      await client.query('ROLLBACK')
      return res.status(200).json(existingResult.rows[0])
    }

    for (const [exerciseId, setNumber] of setEntries) {
      await client.query(
        'INSERT INTO set_logs (session_id, exercise_id, set_number) VALUES ($1, $2, $3)',
        [session.id, exerciseId, setNumber]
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