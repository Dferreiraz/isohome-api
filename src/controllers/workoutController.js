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
  const { workoutType, weekNumber, completedSetsMap } = req.body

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

  const entries = Object.entries(completedSetsMap)
  const totalSets = entries.reduce(
    (acc, [, list]) => acc + (Array.isArray(list) ? list.length : 0),
    0
  )

  if (totalSets === 0) {
    return res.status(400).json({
      error: 'É necessário enviar pelo menos uma série concluída',
    })
  }

  const client = await pool.connect()

  try {
    await client.query('BEGIN')

    const sessionResult = await client.query(
      'INSERT INTO workout_sessions (workout_type, week_number, total_sets) VALUES ($1, $2, $3) RETURNING id, workout_type, week_number, total_sets, completed_at',
      [workoutType, week, totalSets]
    )
    const session = sessionResult.rows[0]

    for (const [exerciseId, setNumbers] of entries) {
      if (!Array.isArray(setNumbers)) continue
      for (const setNumber of setNumbers) {
        await client.query(
          'INSERT INTO set_logs (session_id, exercise_id, set_number) VALUES ($1, $2, $3)',
          [session.id, exerciseId, Number(setNumber)]
        )
      }
    }

    await client.query(
      'UPDATE app_state SET last_workout = $1, current_week = $2 WHERE id = 1',
      [workoutType, week]
    )

    await client.query('COMMIT')
    return res.status(201).json(session)
  } catch (error) {
    await client.query('ROLLBACK')
    console.error('Erro ao salvar sessão de treino:', error)
    return res.status(500).json({ error: 'Erro interno ao salvar treino' })
  } finally {
    client.release()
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