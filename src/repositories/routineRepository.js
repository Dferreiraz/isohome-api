import { pool } from '../config/db.js'

const ALLOWED_UPDATE_COLUMNS = new Set([
  'name',
  'description',
  'sort_order',
  'is_archived',
])

const ROUTINE_COLUMNS =
  'id, user_id, name, description, sort_order, is_archived, created_at, updated_at'

async function fetchRoutineExercises(routineId, client = pool) {
  const result = await client.query(
    `SELECT re.exercise_id, e.name, re.sort_order, re.sets, re.reps_or_time
     FROM routine_exercises re
     JOIN exercises e ON e.id = re.exercise_id
     WHERE re.routine_id = $1
     ORDER BY re.sort_order ASC, re.exercise_id ASC`,
    [routineId],
  )
  return result.rows
}

async function findMissingExercises(client, entries, userId) {
  if (entries.length === 0) return []

  const exerciseIds = entries.map((entry) => entry.exercise_id)
  const result = await client.query(
    `SELECT id
     FROM exercises
     WHERE id = ANY($1::text[])
       AND (user_id IS NULL OR user_id = $2::uuid)`,
    [exerciseIds, userId],
  )
  const found = new Set(result.rows.map((row) => row.id))
  return exerciseIds.filter((id) => !found.has(id))
}

async function insertRoutineExercises(client, routineId, entries) {
  for (const entry of entries) {
    await client.query(
      `INSERT INTO routine_exercises
         (routine_id, exercise_id, sort_order, sets, reps_or_time)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        routineId,
        entry.exercise_id,
        entry.sort_order,
        entry.sets ?? null,
        entry.reps_or_time ?? null,
      ],
    )
  }
}

export async function listRoutines({ includeArchived, userId = null }) {
  const result = await pool.query(
    `SELECT ${ROUTINE_COLUMNS}
     FROM routines
     WHERE ($1::boolean OR COALESCE(is_archived, false) = false)
       AND user_id IS NOT DISTINCT FROM $2::uuid
     ORDER BY sort_order ASC, created_at ASC, id ASC`,
    [includeArchived, userId],
  )

  const routines = []
  for (const routine of result.rows) {
    const exercises = await fetchRoutineExercises(routine.id)
    routines.push({ ...routine, exercises })
  }
  return routines
}

export async function findRoutineById(routineId, userId = null) {
  const result = await pool.query(
    `SELECT ${ROUTINE_COLUMNS}
     FROM routines
     WHERE id = $1
       AND user_id IS NOT DISTINCT FROM $2::uuid`,
    [routineId, userId],
  )

  if (result.rowCount === 0) return null

  const exercises = await fetchRoutineExercises(routineId)
  return { ...result.rows[0], exercises }
}

export async function createRoutine({
  id,
  userId = null,
  name,
  description,
  sortOrder = 0,
  isArchived = false,
  exercises = [],
}) {
  let client = null

  try {
    client = await pool.connect()
    await client.query('BEGIN')

    const missing = await findMissingExercises(client, exercises, userId)
    if (missing.length > 0) {
      await client.query('ROLLBACK')
      return { status: 'missing', missing }
    }

    const routineResult = await client.query(
      `INSERT INTO routines
         (id, user_id, name, description, sort_order, is_archived)
       VALUES ($1, $2, $3, $4, $5, COALESCE($6, false))
       ON CONFLICT (id) DO NOTHING
       RETURNING ${ROUTINE_COLUMNS}`,
      [id, userId, name, description, sortOrder, isArchived],
    )

    const routine = routineResult.rows[0]
    if (!routine) {
      await client.query('ROLLBACK')
      return { status: 'conflict' }
    }

    await insertRoutineExercises(client, id, exercises)
    const routineExercises = await fetchRoutineExercises(id, client)

    await client.query('COMMIT')
    return {
      status: 'ok',
      routine: { ...routine, exercises: routineExercises },
    }
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    throw error
  } finally {
    if (client) client.release()
  }
}

export async function updateRoutine(routineId, fields, userId = null) {
  const entries = Object.entries(fields).filter(([column]) =>
    ALLOWED_UPDATE_COLUMNS.has(column),
  )

  if (entries.length === 0) return null

  const values = []
  const assignments = entries.map(([column, value]) => {
    values.push(value)
    return `${column} = $${values.length}`
  })
  values.push(routineId)
  const idPlaceholder = values.length
  values.push(userId)
  const userPlaceholder = values.length

  const result = await pool.query(
    `UPDATE routines
     SET ${assignments.join(', ')}, updated_at = NOW()
     WHERE id = $${idPlaceholder}
       AND user_id IS NOT DISTINCT FROM $${userPlaceholder}::uuid
     RETURNING ${ROUTINE_COLUMNS}`,
    values,
  )

  if (result.rowCount === 0) return null

  const exercises = await fetchRoutineExercises(routineId)
  return { ...result.rows[0], exercises }
}

export async function archiveRoutine(routineId, userId = null) {
  const result = await pool.query(
    `UPDATE routines
     SET is_archived = true, updated_at = NOW()
     WHERE id = $1
       AND user_id IS NOT DISTINCT FROM $2::uuid
     RETURNING id`,
    [routineId, userId],
  )
  return result.rowCount > 0
}

export async function replaceRoutineExercises(
  routineId,
  entries,
  userId = null,
) {
  let client = null

  try {
    client = await pool.connect()
    await client.query('BEGIN')

    const routineResult = await client.query(
      `SELECT id
       FROM routines
       WHERE id = $1
         AND user_id IS NOT DISTINCT FROM $2::uuid`,
      [routineId, userId],
    )

    if (routineResult.rowCount === 0) {
      await client.query('ROLLBACK')
      return { status: 'not_found' }
    }

    const missing = await findMissingExercises(client, entries, userId)
    if (missing.length > 0) {
      await client.query('ROLLBACK')
      return { status: 'missing', missing }
    }

    await client.query('DELETE FROM routine_exercises WHERE routine_id = $1', [
      routineId,
    ])
    await insertRoutineExercises(client, routineId, entries)
    await client.query('UPDATE routines SET updated_at = NOW() WHERE id = $1', [
      routineId,
    ])

    const updatedResult = await client.query(
      `SELECT ${ROUTINE_COLUMNS} FROM routines WHERE id = $1`,
      [routineId],
    )
    const routineExercises = await fetchRoutineExercises(routineId, client)

    await client.query('COMMIT')
    return {
      status: 'ok',
      routine: { ...updatedResult.rows[0], exercises: routineExercises },
    }
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    throw error
  } finally {
    if (client) client.release()
  }
}
