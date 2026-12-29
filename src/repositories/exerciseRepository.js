import { pool } from '../config/db.js'

const ALLOWED_UPDATE_COLUMNS = new Set([
  'name',
  'muscle_group',
  'equipment',
  'default_sets',
  'default_reps_or_time',
  'is_isometric',
  'is_archived',
  'notes',
])

async function fetchAlternatives(exerciseId, client = pool) {
  const result = await client.query(
    `SELECT e.id, e.name
     FROM exercise_alternatives ea
     JOIN exercises e ON e.id = ea.alternative_id
     WHERE ea.exercise_id = $1
     ORDER BY e.name ASC, e.id ASC`,
    [exerciseId],
  )
  return result.rows
}

export async function listExercises({ includeArchived, userId = null }) {
  const exercisesResult = await pool.query(
    `SELECT *
     FROM exercises
     WHERE ($1::boolean OR COALESCE(is_archived, false) = false)
       AND (user_id IS NULL OR user_id = $2::uuid)
     ORDER BY name ASC, id ASC`,
    [includeArchived, userId],
  )

  const alternativesResult = await pool.query(
    `SELECT ea.exercise_id, e.id AS alternative_id, e.name AS alternative_name
     FROM exercise_alternatives ea
     JOIN exercises e ON e.id = ea.alternative_id
     ORDER BY e.name ASC, e.id ASC`,
  )

  const alternativesByExercise = new Map()

  for (const row of alternativesResult.rows) {
    const list = alternativesByExercise.get(row.exercise_id) || []
    list.push({ id: row.alternative_id, name: row.alternative_name })
    alternativesByExercise.set(row.exercise_id, list)
  }

  return exercisesResult.rows.map((exercise) => ({
    ...exercise,
    alternatives: alternativesByExercise.get(exercise.id) || [],
  }))
}

export async function findExerciseById(exerciseId, userId = null) {
  const result = await pool.query(
    `SELECT *
     FROM exercises
     WHERE id = $1
       AND (user_id IS NULL OR user_id = $2::uuid)`,
    [exerciseId, userId],
  )

  if (result.rowCount === 0) return null

  const alternatives = await fetchAlternatives(exerciseId)
  return { ...result.rows[0], alternatives }
}

export async function createExercise(data, userId = null) {
  const result = await pool.query(
    `INSERT INTO exercises
       (id, name, muscle_group, equipment, default_sets, default_reps_or_time, is_isometric, is_archived, notes, user_id)
     VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, false), COALESCE($8, false), $9, $10)
     ON CONFLICT (id) DO NOTHING
     RETURNING *`,
    [
      data.id,
      data.name,
      data.muscle_group,
      data.equipment,
      data.default_sets,
      data.default_reps_or_time,
      data.is_isometric,
      data.is_archived,
      data.notes,
      userId,
    ],
  )

  if (result.rowCount === 0) return null

  return { ...result.rows[0], alternatives: [] }
}

export async function updateExercise(exerciseId, fields, userId = null) {
  const entries = Object.entries(fields).filter(([column]) =>
    ALLOWED_UPDATE_COLUMNS.has(column),
  )

  if (entries.length === 0) return null

  const values = []
  const assignments = entries.map(([column, value]) => {
    values.push(value)
    return `${column} = $${values.length}`
  })
  values.push(exerciseId)
  const idPlaceholder = values.length
  values.push(userId)
  const userPlaceholder = values.length

  const result = await pool.query(
    `UPDATE exercises
     SET ${assignments.join(', ')}, updated_at = NOW()
     WHERE id = $${idPlaceholder}
       AND (user_id IS NULL OR user_id = $${userPlaceholder}::uuid)
     RETURNING *`,
    values,
  )

  if (result.rowCount === 0) return null

  const alternatives = await fetchAlternatives(exerciseId)
  return { ...result.rows[0], alternatives }
}

export async function archiveExercise(exerciseId, userId = null) {
  const result = await pool.query(
    `UPDATE exercises
     SET is_archived = true, updated_at = NOW()
     WHERE id = $1
       AND (user_id IS NULL OR user_id = $2::uuid)
     RETURNING id`,
    [exerciseId, userId],
  )
  return result.rowCount > 0
}

export async function replaceAlternatives(
  exerciseId,
  alternativeIds,
  userId = null,
) {
  let client = null

  try {
    client = await pool.connect()
    await client.query('BEGIN')

    const exerciseResult = await client.query(
      `SELECT id
       FROM exercises
       WHERE id = $1
         AND (user_id IS NULL OR user_id = $2::uuid)`,
      [exerciseId, userId],
    )

    if (exerciseResult.rowCount === 0) {
      await client.query('ROLLBACK')
      return { status: 'not_found' }
    }

    if (alternativeIds.length > 0) {
      const foundResult = await client.query(
        `SELECT id
         FROM exercises
         WHERE id = ANY($1::text[])
           AND (user_id IS NULL OR user_id = $2::uuid)`,
        [alternativeIds, userId],
      )
      const found = new Set(foundResult.rows.map((row) => row.id))
      const missing = alternativeIds.filter((id) => !found.has(id))

      if (missing.length > 0) {
        await client.query('ROLLBACK')
        return { status: 'missing', missing }
      }
    }

    await client.query(
      'DELETE FROM exercise_alternatives WHERE exercise_id = $1',
      [exerciseId],
    )

    if (alternativeIds.length > 0) {
      await client.query(
        `INSERT INTO exercise_alternatives (exercise_id, alternative_id)
         SELECT $1, alt_id FROM unnest($2::text[]) AS alt(alt_id)`,
        [exerciseId, alternativeIds],
      )
    }

    await client.query(
      'UPDATE exercises SET updated_at = NOW() WHERE id = $1',
      [exerciseId],
    )

    const updatedResult = await client.query(
      'SELECT * FROM exercises WHERE id = $1',
      [exerciseId],
    )
    const alternatives = await fetchAlternatives(exerciseId, client)

    await client.query('COMMIT')

    return {
      status: 'ok',
      exercise: { ...updatedResult.rows[0], alternatives },
    }
  } catch (error) {
    if (client) {
      await client.query('ROLLBACK')
    }
    throw error
  } finally {
    if (client) client.release()
  }
}
