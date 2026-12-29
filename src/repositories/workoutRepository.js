import { pool } from '../config/db.js'

export async function getAppState() {
  const result = await pool.query(
    'SELECT current_week, last_workout FROM app_state WHERE id = 1',
  )
  return result.rows[0] || null
}

export async function updateCurrentWeek(weekNumber) {
  const result = await pool.query(
    'UPDATE app_state SET current_week = $1 WHERE id = 1 RETURNING current_week, last_workout',
    [weekNumber],
  )
  return result.rows[0]
}

export async function listWorkouts(limit, userId = null) {
  const result = await pool.query(
    `SELECT id, workout_type, week_number, total_sets, duration_seconds, completed_at, user_id
     FROM workout_sessions
     WHERE user_id IS NULL OR user_id = $2::uuid
     ORDER BY id DESC
     LIMIT $1`,
    [limit, userId],
  )
  return result.rows
}

export async function findWorkoutById(id, userId = null) {
  const result = await pool.query(
    `SELECT id, workout_type, week_number, total_sets, duration_seconds, completed_at, client_id, user_id
     FROM workout_sessions
     WHERE id = $1
       AND (user_id IS NULL OR user_id = $2::uuid)`,
    [id, userId],
  )
  return result.rows[0] || null
}

export async function listSetLogsBySessionId(sessionId) {
  const result = await pool.query(
    `SELECT id, exercise_id, set_number, weight_kg::double precision AS weight_kg, reps, duration_seconds
     FROM set_logs
     WHERE session_id = $1
     ORDER BY id`,
    [sessionId],
  )
  return result.rows
}

export async function saveWorkoutSession({
  workoutType,
  week,
  totalSets,
  durationSeconds,
  completedAt,
  clientId,
  userId = null,
  setEntries,
}) {
  let client = null

  try {
    client = await pool.connect()
    await client.query('BEGIN')

    const sessionResult = await client.query(
      `INSERT INTO workout_sessions (workout_type, week_number, total_sets, duration_seconds, completed_at, client_id, user_id)
       VALUES ($1, $2, $3, $4, COALESCE($5::timestamptz, NOW()), $6, $7)
       ON CONFLICT (client_id) DO NOTHING
       RETURNING id, workout_type, week_number, total_sets, duration_seconds, completed_at, client_id, user_id`,
      [
        workoutType,
        week,
        totalSets,
        durationSeconds,
        completedAt,
        clientId,
        userId,
      ],
    )

    const session = sessionResult.rows[0]

    if (!session) {
      // Reenvio do mesmo client_id: retorna a sessão existente sem duplicar set_logs.
      const existingResult = await client.query(
        `SELECT id, workout_type, week_number, total_sets, duration_seconds, completed_at, client_id, user_id
         FROM workout_sessions
         WHERE client_id = $1`,
        [clientId],
      )
      await client.query('ROLLBACK')
      return { created: false, session: existingResult.rows[0] }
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
        ],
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
      [workoutType, week, session.completed_at, session.id],
    )

    await client.query('COMMIT')
    return { created: true, session }
  } catch (error) {
    if (client) {
      await client.query('ROLLBACK')
    }
    throw error
  } finally {
    if (client) client.release()
  }
}

export async function resetWorkouts() {
  let client = null

  try {
    client = await pool.connect()
    await client.query('BEGIN')

    await client.query(
      'TRUNCATE TABLE set_logs, workout_sessions RESTART IDENTITY CASCADE',
    )
    await client.query(
      'UPDATE app_state SET current_week = 1, last_workout = NULL WHERE id = 1',
    )

    await client.query('COMMIT')
  } catch (error) {
    if (client) {
      await client.query('ROLLBACK')
    }
    throw error
  } finally {
    if (client) client.release()
  }
}

export async function deleteWorkoutById(id, userId = null) {
  const result = await pool.query(
    `DELETE FROM workout_sessions
     WHERE id = $1
       AND (user_id IS NULL OR user_id = $2::uuid)
     RETURNING id`,
    [id, userId],
  )
  return result.rowCount > 0
}

export async function findLastExerciseLog(exerciseId, userId = null) {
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
       AND (ws.user_id IS NULL OR ws.user_id = $2::uuid)
     ORDER BY ws.completed_at DESC, sl.id DESC
     LIMIT 1`,
    [exerciseId, userId],
  )
  return result.rows[0] || null
}
