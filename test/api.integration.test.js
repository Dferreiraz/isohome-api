import { after, afterEach, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { app } from '../src/app.js'
import { pool } from '../src/config/db.js'
import { env } from '../src/config/env.js'

const CLIENT_ID = '123e4567-e89b-12d3-a456-426614174000'
const originalQuery = pool.query
const originalConnect = pool.connect

env.jwtSecret = 'test-secret-com-pelo-menos-32-caracteres'
env.jwtExpiresIn = '30d'

let server
let baseUrl

function makeExercise(overrides = {}) {
  return {
    id: 'wall-sit',
    name: 'Wall Sit',
    muscle_group: 'pernas',
    equipment: 'nenhum',
    default_sets: 4,
    default_reps_or_time: '30-45s',
    is_isometric: true,
    is_archived: false,
    notes: null,
    user_id: null,
    created_at: '2026-12-20T10:00:00.000Z',
    updated_at: '2026-12-20T10:00:00.000Z',
    ...overrides,
  }
}

function makeSession(overrides = {}) {
  return {
    id: 1,
    workout_type: 'A',
    week_number: 2,
    total_sets: 1,
    duration_seconds: 1200,
    completed_at: '2026-12-26T12:00:00.000Z',
    client_id: null,
    user_id: null,
    ...overrides,
  }
}

function createFakeDb() {
  const db = {
    appState: { current_week: 1, last_workout: null },
    sessions: [],
    setLogs: [],
    exercises: [],
    alternatives: [],
    users: [],
    routines: [],
    routineExercises: [],
    now: '2026-12-26T12:00:00.000Z',
    releases: 0,
  }

  let uuidSequence = 0
  const ok = (rows = []) => ({ rows, rowCount: rows.length })
  const nextId = (rows) =>
    rows.reduce((max, row) => Math.max(max, row.id), 0) + 1
  const nextUuid = () => {
    uuidSequence += 1
    return `00000000-0000-4000-8000-${String(uuidSequence).padStart(12, '0')}`
  }
  const findExercise = (id) =>
    db.exercises.find((exercise) => exercise.id === id)
  const findUser = (id) => db.users.find((user) => user.id === id)
  const findRoutine = (id) => db.routines.find((routine) => routine.id === id)
  const sameOwner = (routine, userId) =>
    (routine.user_id ?? null) === (userId ?? null)
  const canSeeExercise = (exercise, userId) =>
    exercise.user_id == null || exercise.user_id === userId
  const canSeeSession = (session, userId) =>
    session.user_id == null || session.user_id === userId
  const routineColumns = (routine) => ({
    id: routine.id,
    user_id: routine.user_id ?? null,
    name: routine.name,
    description: routine.description ?? null,
    sort_order: routine.sort_order ?? 0,
    is_archived: routine.is_archived ?? false,
    created_at: routine.created_at,
    updated_at: routine.updated_at,
  })
  const listRoutineExercises = (routineId) =>
    db.routineExercises
      .filter((item) => item.routine_id === routineId)
      .map((item) => {
        const exercise = findExercise(item.exercise_id)
        if (!exercise) return null
        return {
          exercise_id: item.exercise_id,
          name: exercise.name,
          sort_order: item.sort_order ?? 0,
          sets: item.sets ?? null,
          reps_or_time: item.reps_or_time ?? null,
        }
      })
      .filter(Boolean)
      .sort((a, b) => {
        if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order
        return a.exercise_id < b.exercise_id ? -1 : 1
      })
  const byNameThenId = (a, b) => {
    const nameA = a.name ?? a.alternative_name
    const nameB = b.name ?? b.alternative_name
    if (nameA !== nameB) return nameA < nameB ? -1 : 1
    const idA = a.id ?? a.alternative_id
    const idB = b.id ?? b.alternative_id
    if (idA === idB) return 0
    return idA < idB ? -1 : 1
  }
  const findAlternatives = (exerciseId) =>
    db.alternatives
      .filter((alternative) => alternative.exercise_id === exerciseId)
      .map((alternative) => findExercise(alternative.alternative_id))
      .filter(Boolean)
      .map((exercise) => ({ id: exercise.id, name: exercise.name }))
      .sort(byNameThenId)

  async function query(rawSql, params = []) {
    const q = rawSql.replace(/\s+/g, ' ').trim()

    if (q === 'BEGIN' || q === 'COMMIT' || q === 'ROLLBACK') return ok()
    if (q === 'SELECT 1') return ok([{ '?column?': 1 }])

    if (q.startsWith('INSERT INTO users (name, email, password_hash)')) {
      const [name, email, passwordHash] = params
      if (db.users.some((user) => user.email === email)) return ok()

      const user = {
        id: nextUuid(),
        name: name ?? null,
        email,
        password_hash: passwordHash,
        created_at: db.now,
        updated_at: db.now,
      }
      db.users.push(user)
      return ok([
        {
          id: user.id,
          name: user.name,
          email: user.email,
          created_at: user.created_at,
          updated_at: user.updated_at,
        },
      ])
    }

    if (
      q.startsWith(
        'SELECT id, name, email, password_hash, created_at, updated_at FROM users WHERE email = $1',
      )
    ) {
      const user = db.users.find((item) => item.email === params[0])
      return ok(user ? [{ ...user }] : [])
    }

    if (
      q.startsWith(
        'SELECT id, name, email, created_at, updated_at FROM users WHERE id = $1',
      )
    ) {
      const user = findUser(params[0])
      return ok(
        user
          ? [
              {
                id: user.id,
                name: user.name,
                email: user.email,
                created_at: user.created_at,
                updated_at: user.updated_at,
              },
            ]
          : [],
      )
    }

    if (q === 'SELECT current_week, last_workout FROM app_state WHERE id = 1') {
      return ok(db.appState ? [{ ...db.appState }] : [])
    }

    if (
      q.startsWith(
        'UPDATE app_state SET current_week = $1 WHERE id = 1 RETURNING current_week, last_workout',
      )
    ) {
      db.appState.current_week = Number(params[0])
      return ok([{ ...db.appState }])
    }

    if (
      q === 'TRUNCATE TABLE set_logs, workout_sessions RESTART IDENTITY CASCADE'
    ) {
      db.sessions.length = 0
      db.setLogs.length = 0
      return ok()
    }

    if (
      q ===
      'UPDATE app_state SET current_week = 1, last_workout = NULL WHERE id = 1'
    ) {
      db.appState = { current_week: 1, last_workout: null }
      return ok()
    }

    if (q.startsWith('INSERT INTO workout_sessions')) {
      const [
        workoutType,
        week,
        totalSets,
        durationSeconds,
        completedAt,
        clientId,
        userId,
      ] = params

      if (
        clientId != null &&
        db.sessions.some((session) => session.client_id === clientId)
      ) {
        return ok()
      }

      const session = {
        id: nextId(db.sessions),
        workout_type: workoutType,
        week_number: week,
        total_sets: totalSets,
        duration_seconds: durationSeconds,
        completed_at:
          completedAt instanceof Date
            ? completedAt.toISOString()
            : (completedAt ?? db.now),
        client_id: clientId,
        user_id: userId ?? null,
      }
      db.sessions.push(session)
      return ok([{ ...session }])
    }

    if (
      q.startsWith(
        'SELECT id, workout_type, week_number, total_sets, duration_seconds, completed_at, client_id, user_id FROM workout_sessions WHERE client_id = $1',
      )
    ) {
      const session = db.sessions.find((item) => item.client_id === params[0])
      return ok(session ? [{ ...session }] : [])
    }

    if (
      q.startsWith(
        'SELECT id, workout_type, week_number, total_sets, duration_seconds, completed_at, user_id FROM workout_sessions WHERE user_id IS NULL OR user_id = $2::uuid ORDER BY id DESC LIMIT $1',
      )
    ) {
      const limit = Number(params[0])
      const userId = params[1] ?? null
      const rows = [...db.sessions]
        .filter((session) => canSeeSession(session, userId))
        .sort((a, b) => b.id - a.id)
        .slice(0, limit)
        .map((session) => ({
          id: session.id,
          workout_type: session.workout_type,
          week_number: session.week_number,
          total_sets: session.total_sets,
          duration_seconds: session.duration_seconds,
          completed_at: session.completed_at,
          user_id: session.user_id ?? null,
        }))
      return ok(rows)
    }

    if (
      q.startsWith(
        'SELECT id, workout_type, week_number, total_sets, duration_seconds, completed_at, client_id, user_id FROM workout_sessions WHERE id = $1 AND (user_id IS NULL OR user_id = $2::uuid)',
      )
    ) {
      const userId = params[1] ?? null
      const session = db.sessions.find(
        (item) => item.id === Number(params[0]) && canSeeSession(item, userId),
      )
      return ok(session ? [{ ...session }] : [])
    }

    if (q.startsWith('INSERT INTO set_logs')) {
      const [
        sessionId,
        exerciseId,
        setNumber,
        weightKg,
        reps,
        durationSeconds,
      ] = params
      db.setLogs.push({
        id: nextId(db.setLogs),
        session_id: sessionId,
        exercise_id: exerciseId,
        set_number: setNumber,
        weight_kg: weightKg,
        reps,
        duration_seconds: durationSeconds,
      })
      return ok()
    }

    if (
      q.startsWith('UPDATE app_state SET last_workout = $1, current_week = $2')
    ) {
      db.appState = {
        ...db.appState,
        last_workout: params[0],
        current_week: Number(params[1]),
      }
      return ok()
    }

    if (
      q.startsWith(
        'SELECT id, exercise_id, set_number, weight_kg::double precision AS weight_kg, reps, duration_seconds FROM set_logs WHERE session_id = $1 ORDER BY id',
      )
    ) {
      const rows = db.setLogs
        .filter((log) => log.session_id === Number(params[0]))
        .sort((a, b) => a.id - b.id)
        .map((log) => ({
          id: log.id,
          exercise_id: log.exercise_id,
          set_number: log.set_number,
          weight_kg: log.weight_kg,
          reps: log.reps,
          duration_seconds: log.duration_seconds,
        }))
      return ok(rows)
    }

    if (
      q ===
      'DELETE FROM workout_sessions WHERE id = $1 AND (user_id IS NULL OR user_id = $2::uuid) RETURNING id'
    ) {
      const id = Number(params[0])
      const userId = params[1] ?? null
      const index = db.sessions.findIndex(
        (session) => session.id === id && canSeeSession(session, userId),
      )
      if (index === -1) return ok()
      db.sessions.splice(index, 1)
      db.setLogs = db.setLogs.filter((log) => log.session_id !== id)
      return ok([{ id }])
    }

    if (
      q.startsWith('SELECT sl.id, sl.session_id, sl.exercise_id, sl.set_number')
    ) {
      const userId = params[1] ?? null
      const rows = db.setLogs
        .filter((log) => log.exercise_id === params[0])
        .map((log) => {
          const session = db.sessions.find((item) => item.id === log.session_id)
          if (!session || !canSeeSession(session, userId)) return null
          return {
            id: log.id,
            session_id: log.session_id,
            exercise_id: log.exercise_id,
            set_number: log.set_number,
            weight_kg: log.weight_kg,
            reps: log.reps,
            duration_seconds: log.duration_seconds,
            completed_at: session.completed_at,
            week_number: session.week_number,
          }
        })
        .filter(Boolean)
        .sort((a, b) => {
          if (a.completed_at !== b.completed_at) {
            return a.completed_at < b.completed_at ? 1 : -1
          }
          return b.id - a.id
        })
      return ok(rows.length ? [rows[0]] : [])
    }

    if (
      q.startsWith(
        'SELECT * FROM exercises WHERE ($1::boolean OR COALESCE(is_archived, false) = false) AND (user_id IS NULL OR user_id = $2::uuid) ORDER BY name ASC, id ASC',
      )
    ) {
      const includeArchived = Boolean(params[0])
      const userId = params[1] ?? null
      const rows = db.exercises
        .filter(
          (exercise) =>
            (includeArchived || exercise.is_archived !== true) &&
            canSeeExercise(exercise, userId),
        )
        .sort(byNameThenId)
        .map((exercise) => ({ ...exercise }))
      return ok(rows)
    }

    if (
      q.startsWith(
        'SELECT ea.exercise_id, e.id AS alternative_id, e.name AS alternative_name FROM exercise_alternatives ea',
      )
    ) {
      const rows = db.alternatives
        .map((alternative) => {
          const exercise = findExercise(alternative.alternative_id)
          return exercise
            ? {
                exercise_id: alternative.exercise_id,
                alternative_id: exercise.id,
                alternative_name: exercise.name,
              }
            : null
        })
        .filter(Boolean)
        .sort((a, b) => {
          if (a.alternative_name !== b.alternative_name) {
            return a.alternative_name < b.alternative_name ? -1 : 1
          }
          return a.alternative_id < b.alternative_id ? -1 : 1
        })
      return ok(rows)
    }

    if (
      q ===
      'SELECT * FROM exercises WHERE id = $1 AND (user_id IS NULL OR user_id = $2::uuid)'
    ) {
      const exercise = findExercise(params[0])
      const userId = params[1] ?? null
      return ok(
        exercise && canSeeExercise(exercise, userId) ? [{ ...exercise }] : [],
      )
    }

    if (q === 'SELECT * FROM exercises WHERE id = $1') {
      const exercise = findExercise(params[0])
      return ok(exercise ? [{ ...exercise }] : [])
    }

    if (
      q.startsWith(
        'SELECT e.id, e.name FROM exercise_alternatives ea JOIN exercises e ON e.id = ea.alternative_id WHERE ea.exercise_id = $1',
      )
    ) {
      return ok(findAlternatives(params[0]))
    }

    if (q.startsWith('INSERT INTO exercises')) {
      const [
        id,
        name,
        muscleGroup,
        equipment,
        defaultSets,
        defaultRepsOrTime,
        isIsometric,
        isArchived,
        notes,
        userId,
      ] = params

      if (findExercise(id)) return ok()

      const exercise = {
        id,
        name,
        muscle_group: muscleGroup ?? null,
        equipment: equipment ?? null,
        default_sets: defaultSets ?? null,
        default_reps_or_time: defaultRepsOrTime ?? null,
        is_isometric: isIsometric ?? false,
        is_archived: isArchived ?? false,
        notes: notes ?? null,
        user_id: userId ?? null,
        created_at: db.now,
        updated_at: db.now,
      }
      db.exercises.push(exercise)
      return ok([{ ...exercise }])
    }

    const updateMatch = q.match(
      /^UPDATE exercises SET (.+), updated_at = NOW\(\) WHERE id = \$(\d+) AND \(user_id IS NULL OR user_id = \$(\d+)::uuid\) RETURNING \*$/,
    )
    if (updateMatch) {
      const [, assignments, idPlaceholder, userPlaceholder] = updateMatch
      const exercise = findExercise(params[Number(idPlaceholder) - 1])
      const userId = params[Number(userPlaceholder) - 1] ?? null
      if (!exercise || !canSeeExercise(exercise, userId)) return ok()

      for (const [, column, placeholder] of assignments.matchAll(
        /(\w+) = \$(\d+)/g,
      )) {
        exercise[column] = params[Number(placeholder) - 1]
      }
      exercise.updated_at = db.now
      return ok([{ ...exercise }])
    }

    if (
      q ===
      'UPDATE exercises SET is_archived = true, updated_at = NOW() WHERE id = $1 AND (user_id IS NULL OR user_id = $2::uuid) RETURNING id'
    ) {
      const exercise = findExercise(params[0])
      const userId = params[1] ?? null
      if (!exercise || !canSeeExercise(exercise, userId)) return ok()
      exercise.is_archived = true
      exercise.updated_at = db.now
      return ok([{ id: exercise.id }])
    }

    if (
      q ===
      'SELECT id FROM exercises WHERE id = $1 AND (user_id IS NULL OR user_id = $2::uuid)'
    ) {
      const exercise = findExercise(params[0])
      const userId = params[1] ?? null
      return ok(
        exercise && canSeeExercise(exercise, userId)
          ? [{ id: exercise.id }]
          : [],
      )
    }

    if (
      q ===
      'SELECT id FROM exercises WHERE id = ANY($1::text[]) AND (user_id IS NULL OR user_id = $2::uuid)'
    ) {
      const ids = new Set(params[0] || [])
      const userId = params[1] ?? null
      const rows = db.exercises
        .filter(
          (exercise) =>
            ids.has(exercise.id) && canSeeExercise(exercise, userId),
        )
        .map((exercise) => ({ id: exercise.id }))
      return ok(rows)
    }

    if (q === 'DELETE FROM exercise_alternatives WHERE exercise_id = $1') {
      db.alternatives = db.alternatives.filter(
        (alternative) => alternative.exercise_id !== params[0],
      )
      return ok()
    }

    if (
      q.startsWith(
        'INSERT INTO exercise_alternatives (exercise_id, alternative_id)',
      )
    ) {
      const [exerciseId, alternativeIds] = params
      for (const alternativeId of alternativeIds) {
        const exists = db.alternatives.some(
          (alternative) =>
            alternative.exercise_id === exerciseId &&
            alternative.alternative_id === alternativeId,
        )
        if (!exists) {
          db.alternatives.push({
            exercise_id: exerciseId,
            alternative_id: alternativeId,
          })
        }
      }
      return ok()
    }

    if (q === 'UPDATE exercises SET updated_at = NOW() WHERE id = $1') {
      const exercise = findExercise(params[0])
      if (exercise) exercise.updated_at = db.now
      return ok()
    }

    if (
      q ===
      'SELECT id, user_id, name, description, sort_order, is_archived, created_at, updated_at FROM routines WHERE ($1::boolean OR COALESCE(is_archived, false) = false) AND user_id IS NOT DISTINCT FROM $2::uuid ORDER BY sort_order ASC, created_at ASC, id ASC'
    ) {
      const includeArchived = Boolean(params[0])
      const userId = params[1] ?? null
      const rows = db.routines
        .filter(
          (routine) =>
            (includeArchived || routine.is_archived !== true) &&
            sameOwner(routine, userId),
        )
        .sort((a, b) => {
          if (a.sort_order !== b.sort_order) {
            return a.sort_order - b.sort_order
          }
          if (a.created_at !== b.created_at) {
            return a.created_at < b.created_at ? -1 : 1
          }
          return a.id < b.id ? -1 : 1
        })
        .map(routineColumns)
      return ok(rows)
    }

    if (
      q ===
      'SELECT id, user_id, name, description, sort_order, is_archived, created_at, updated_at FROM routines WHERE id = $1 AND user_id IS NOT DISTINCT FROM $2::uuid'
    ) {
      const routine = findRoutine(params[0])
      const userId = params[1] ?? null
      return ok(
        routine && sameOwner(routine, userId) ? [routineColumns(routine)] : [],
      )
    }

    if (
      q ===
      'SELECT re.exercise_id, e.name, re.sort_order, re.sets, re.reps_or_time FROM routine_exercises re JOIN exercises e ON e.id = re.exercise_id WHERE re.routine_id = $1 ORDER BY re.sort_order ASC, re.exercise_id ASC'
    ) {
      return ok(listRoutineExercises(params[0]))
    }

    if (q.startsWith('INSERT INTO routines (id, user_id, name, description')) {
      const [id, userId, name, description, sortOrder, isArchived] = params
      if (findRoutine(id)) return ok()

      const routine = {
        id,
        user_id: userId ?? null,
        name,
        description: description ?? null,
        sort_order: sortOrder ?? 0,
        is_archived: isArchived ?? false,
        created_at: db.now,
        updated_at: db.now,
      }
      db.routines.push(routine)
      return ok([routineColumns(routine)])
    }

    if (
      q ===
      'INSERT INTO routine_exercises (routine_id, exercise_id, sort_order, sets, reps_or_time) VALUES ($1, $2, $3, $4, $5)'
    ) {
      const [routineId, exerciseId, sortOrder, sets, repsOrTime] = params
      db.routineExercises.push({
        routine_id: routineId,
        exercise_id: exerciseId,
        sort_order: sortOrder ?? 0,
        sets: sets ?? null,
        reps_or_time: repsOrTime ?? null,
      })
      return ok()
    }

    const routineUpdateMatch = q.match(
      /^UPDATE routines SET (.+), updated_at = NOW\(\) WHERE id = \$(\d+) AND user_id IS NOT DISTINCT FROM \$(\d+)::uuid RETURNING id, user_id, name, description, sort_order, is_archived, created_at, updated_at$/,
    )
    if (routineUpdateMatch) {
      const [, assignments, idPlaceholder, userPlaceholder] = routineUpdateMatch
      const routine = findRoutine(params[Number(idPlaceholder) - 1])
      const userId = params[Number(userPlaceholder) - 1] ?? null
      if (!routine || !sameOwner(routine, userId)) return ok()

      for (const [, column, placeholder] of assignments.matchAll(
        /(\w+) = \$(\d+)/g,
      )) {
        routine[column] = params[Number(placeholder) - 1]
      }
      routine.updated_at = db.now
      return ok([routineColumns(routine)])
    }

    if (
      q ===
      'UPDATE routines SET is_archived = true, updated_at = NOW() WHERE id = $1 AND user_id IS NOT DISTINCT FROM $2::uuid RETURNING id'
    ) {
      const routine = findRoutine(params[0])
      const userId = params[1] ?? null
      if (!routine || !sameOwner(routine, userId)) return ok()
      routine.is_archived = true
      routine.updated_at = db.now
      return ok([{ id: routine.id }])
    }

    if (
      q ===
      'SELECT id FROM routines WHERE id = $1 AND user_id IS NOT DISTINCT FROM $2::uuid'
    ) {
      const routine = findRoutine(params[0])
      const userId = params[1] ?? null
      return ok(
        routine && sameOwner(routine, userId) ? [{ id: routine.id }] : [],
      )
    }

    if (q === 'DELETE FROM routine_exercises WHERE routine_id = $1') {
      db.routineExercises = db.routineExercises.filter(
        (item) => item.routine_id !== params[0],
      )
      return ok()
    }

    if (q === 'UPDATE routines SET updated_at = NOW() WHERE id = $1') {
      const routine = findRoutine(params[0])
      if (routine) routine.updated_at = db.now
      return ok()
    }

    if (
      q ===
      'SELECT id, user_id, name, description, sort_order, is_archived, created_at, updated_at FROM routines WHERE id = $1'
    ) {
      const routine = findRoutine(params[0])
      return ok(routine ? [routineColumns(routine)] : [])
    }

    throw new Error(`SQL não suportado pelo fake DB: ${q}`)
  }

  db.query = query
  db.connect = async () => ({
    query,
    release: () => {
      db.releases += 1
    },
  })

  return db
}

function useFakeDb(seed) {
  const fake = createFakeDb()
  if (seed) seed(fake)
  pool.query = (sql, params) => fake.query(sql, params)
  pool.connect = () => fake.connect()
  return fake
}

async function api(path, { method = 'GET', body, token } = {}) {
  const headers = {}
  if (body !== undefined) headers['content-type'] = 'application/json'
  if (token) headers.authorization = `Bearer ${token}`

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: Object.keys(headers).length > 0 ? headers : undefined,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()

  let parsed = null
  if (text) {
    try {
      parsed = JSON.parse(text)
    } catch {
      parsed = text
    }
  }

  return { status: response.status, body: parsed, headers: response.headers }
}

async function registerUser({
  email = 'alice@example.com',
  password = 'secret123',
  name = 'Alice',
} = {}) {
  return api('/api/auth/register', {
    method: 'POST',
    body: { email, password, name },
  })
}

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve)
  })
  const { port } = server.address()
  baseUrl = `http://127.0.0.1:${port}`
})

after(async () => {
  server.closeAllConnections?.()
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()))
  })
})

beforeEach(() => {
  pool.query = async () => {
    throw new Error('pool.query chamado sem stub de teste')
  }
  pool.connect = async () => {
    throw new Error('pool.connect chamado sem stub de teste')
  }
})

afterEach(() => {
  pool.query = originalQuery
  pool.connect = originalConnect
})

test('GET /docs serve o Swagger UI com a especificação OpenAPI', async () => {
  const response = await fetch(`${baseUrl}/docs`)
  const html = await response.text()

  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /text\/html/)
  assert.match(html, /id="swagger-ui"/)
  assert.match(html, /swagger-ui-init\.js/)

  const csp = response.headers.get('content-security-policy')
  assert.match(csp, /script-src 'self'/)
  assert.doesNotMatch(csp, /upgrade-insecure-requests/)

  const initResponse = await fetch(`${baseUrl}/docs/swagger-ui-init.js`)
  const init = await initResponse.text()
  assert.equal(initResponse.status, 200)
  assert.match(init, /"version": "1\.4\.0"/)
  assert.match(init, /"bearerAuth"/)
  assert.match(init, /isohome-api\.onrender\.com/)
})

test('GET /health retorna 200 quando o banco responde', async () => {
  useFakeDb()

  const { status, body } = await api('/health')
  assert.equal(status, 200)
  assert.deepEqual(body, { status: 'ok', database: 'connected' })
})

test('GET /health retorna 500 quando o banco falha', async () => {
  pool.query = async () => {
    throw new Error('banco indisponível')
  }
  const originalError = console.error
  console.error = () => {}

  try {
    const { status, body } = await api('/health')
    assert.equal(status, 500)
    assert.deepEqual(body, { status: 'error', database: 'disconnected' })
  } finally {
    console.error = originalError
  }
})

test('GET /api/exercises lista exercícios ativos com alternativas e respeita includeArchived', async () => {
  useFakeDb((db) => {
    db.exercises.push(
      makeExercise({ id: 'wall-sit', name: 'Wall Sit' }),
      makeExercise({ id: 'agachamento-livre', name: 'Agachamento Livre' }),
      makeExercise({ id: 'antigo', name: 'Antigo', is_archived: true }),
    )
    db.alternatives.push({
      exercise_id: 'wall-sit',
      alternative_id: 'agachamento-livre',
    })
  })

  const active = await api('/api/exercises')
  assert.equal(active.status, 200)
  assert.deepEqual(
    active.body.map((exercise) => exercise.id),
    ['agachamento-livre', 'wall-sit'],
  )
  assert.deepEqual(
    active.body.find((exercise) => exercise.id === 'wall-sit').alternatives,
    [{ id: 'agachamento-livre', name: 'Agachamento Livre' }],
  )

  const all = await api('/api/exercises?includeArchived=true')
  assert.equal(all.status, 200)
  assert.deepEqual(
    all.body.map((exercise) => exercise.id),
    ['agachamento-livre', 'antigo', 'wall-sit'],
  )
})

test('POST /api/exercises cria exercício e retorna 201', async () => {
  const db = useFakeDb()

  const { status, body } = await api('/api/exercises', {
    method: 'POST',
    body: {
      id: 'wall-sit-custom',
      name: '  Wall Sit Custom  ',
      muscleGroup: 'pernas',
      equipment: 'nenhum',
      defaultSets: 4,
      defaultRepsOrTime: '30-45s',
      isIsometric: true,
      notes: 'Isometria contra a parede',
    },
  })

  assert.equal(status, 201)
  assert.equal(body.id, 'wall-sit-custom')
  assert.equal(body.name, 'Wall Sit Custom')
  assert.equal(body.is_isometric, true)
  assert.equal(body.is_archived, false)
  assert.deepEqual(body.alternatives, [])
  assert.equal(db.exercises.length, 1)
})

test('POST /api/exercises valida o payload', async () => {
  useFakeDb()

  const invalidId = await api('/api/exercises', {
    method: 'POST',
    body: { id: '-invalido', name: 'X' },
  })
  assert.equal(invalidId.status, 400)
  assert.match(invalidId.body.error, /id é obrigatório/)

  const invalidName = await api('/api/exercises', {
    method: 'POST',
    body: { id: 'wall-sit', name: '   ' },
  })
  assert.equal(invalidName.status, 400)
  assert.match(invalidName.body.error, /name é obrigatório/)

  const invalidSets = await api('/api/exercises', {
    method: 'POST',
    body: { id: 'wall-sit', name: 'Wall Sit', defaultSets: -1 },
  })
  assert.equal(invalidSets.status, 400)
  assert.match(invalidSets.body.error, /defaultSets/)
})

test('POST /api/exercises retorna 409 para id duplicado', async () => {
  useFakeDb((db) => {
    db.exercises.push(makeExercise({ id: 'wall-sit', name: 'Wall Sit' }))
  })

  const { status, body } = await api('/api/exercises', {
    method: 'POST',
    body: { id: 'wall-sit', name: 'Outro' },
  })
  assert.equal(status, 409)
  assert.match(body.error, /já existe/i)
})

test('GET /api/exercises/:exerciseId retorna exercício com alternativas', async () => {
  useFakeDb((db) => {
    db.exercises.push(
      makeExercise({ id: 'wall-sit', name: 'Wall Sit' }),
      makeExercise({ id: 'agachamento-livre', name: 'Agachamento Livre' }),
    )
    db.alternatives.push({
      exercise_id: 'wall-sit',
      alternative_id: 'agachamento-livre',
    })
  })

  const found = await api('/api/exercises/wall-sit')
  assert.equal(found.status, 200)
  assert.equal(found.body.id, 'wall-sit')
  assert.deepEqual(found.body.alternatives, [
    { id: 'agachamento-livre', name: 'Agachamento Livre' },
  ])

  const missing = await api('/api/exercises/nao-existe')
  assert.equal(missing.status, 404)

  const invalid = await api('/api/exercises/-invalido')
  assert.equal(invalid.status, 400)
})

test('PATCH /api/exercises/:exerciseId atualiza campos parcialmente', async () => {
  const db = useFakeDb((db) => {
    db.exercises.push(
      makeExercise({ id: 'wall-sit', name: 'Wall Sit', default_sets: 4 }),
    )
  })

  const { status, body } = await api('/api/exercises/wall-sit', {
    method: 'PATCH',
    body: { name: 'Wall Sit 2', defaultSets: 5, notes: 'Aumentar 10s' },
  })

  assert.equal(status, 200)
  assert.equal(body.name, 'Wall Sit 2')
  assert.equal(body.default_sets, 5)
  assert.equal(body.notes, 'Aumentar 10s')
  assert.equal(body.updated_at, db.now)
  assert.deepEqual(body.alternatives, [])
})

test('PATCH /api/exercises/:exerciseId valida payload e retorna 404', async () => {
  useFakeDb((db) => db.exercises.push(makeExercise()))

  const empty = await api('/api/exercises/wall-sit', {
    method: 'PATCH',
    body: {},
  })
  assert.equal(empty.status, 400)
  assert.match(empty.body.error, /Nenhum campo válido/)

  const invalid = await api('/api/exercises/wall-sit', {
    method: 'PATCH',
    body: { defaultSets: 'abc' },
  })
  assert.equal(invalid.status, 400)

  const missing = await api('/api/exercises/inexistente', {
    method: 'PATCH',
    body: { notes: 'x' },
  })
  assert.equal(missing.status, 404)
})

test('DELETE /api/exercises/:exerciseId arquiva o exercício (soft delete)', async () => {
  const db = useFakeDb((db) =>
    db.exercises.push(makeExercise({ id: 'wall-sit' })),
  )

  const archived = await api('/api/exercises/wall-sit', { method: 'DELETE' })
  assert.equal(archived.status, 204)
  assert.equal(db.exercises[0].is_archived, true)

  const active = await api('/api/exercises')
  assert.equal(active.status, 200)
  assert.deepEqual(active.body, [])

  const missing = await api('/api/exercises/nao-existe', { method: 'DELETE' })
  assert.equal(missing.status, 404)

  const invalid = await api('/api/exercises/-invalido', { method: 'DELETE' })
  assert.equal(invalid.status, 400)
})

test('PUT /api/exercises/:exerciseId/alternatives substitui alternativas', async () => {
  const db = useFakeDb((db) => {
    db.exercises.push(
      makeExercise({ id: 'wall-sit', name: 'Wall Sit' }),
      makeExercise({ id: 'agachamento-livre', name: 'Agachamento Livre' }),
      makeExercise({ id: 'leg-press', name: 'Leg Press' }),
    )
    db.alternatives.push({
      exercise_id: 'wall-sit',
      alternative_id: 'agachamento-livre',
    })
  })

  const { status, body } = await api('/api/exercises/wall-sit/alternatives', {
    method: 'PUT',
    body: {
      alternativeIds: ['leg-press', 'agachamento-livre', 'leg-press'],
    },
  })

  assert.equal(status, 200)
  assert.equal(body.id, 'wall-sit')
  assert.deepEqual(
    body.alternatives.map((alternative) => alternative.id),
    ['agachamento-livre', 'leg-press'],
  )
  assert.equal(db.releases, 1)
})

test('PUT /api/exercises/:exerciseId/alternatives valida alternativas', async () => {
  useFakeDb((db) => {
    db.exercises.push(
      makeExercise({ id: 'wall-sit', name: 'Wall Sit' }),
      makeExercise({ id: 'agachamento-livre', name: 'Agachamento Livre' }),
    )
  })

  const invalidList = await api('/api/exercises/wall-sit/alternatives', {
    method: 'PUT',
    body: { alternativeIds: 'wall-sit' },
  })
  assert.equal(invalidList.status, 400)

  const self = await api('/api/exercises/wall-sit/alternatives', {
    method: 'PUT',
    body: { alternativeIds: ['wall-sit'] },
  })
  assert.equal(self.status, 400)
  assert.match(self.body.error, /não pode ser alternativa de si mesmo/)

  const missingAlternative = await api('/api/exercises/wall-sit/alternatives', {
    method: 'PUT',
    body: { alternativeIds: ['agachamento-livre', 'inexistente'] },
  })
  assert.equal(missingAlternative.status, 400)
  assert.deepEqual(missingAlternative.body.missing, ['inexistente'])

  const missingExercise = await api('/api/exercises/nao-existe/alternatives', {
    method: 'PUT',
    body: { alternativeIds: [] },
  })
  assert.equal(missingExercise.status, 404)
})

test('GET /api/workouts lista sessões respeitando o limite', async () => {
  useFakeDb((db) => {
    db.sessions.push(
      makeSession({ id: 1, workout_type: 'A', week_number: 1 }),
      makeSession({ id: 2, workout_type: 'B', week_number: 2 }),
      makeSession({ id: 3, workout_type: 'A', week_number: 3 }),
    )
  })

  const limited = await api('/api/workouts?limit=2')
  assert.equal(limited.status, 200)
  assert.deepEqual(
    limited.body.map((session) => session.id),
    [3, 2],
  )
  assert.equal('client_id' in limited.body[0], false)

  const fallback = await api('/api/workouts?limit=abc')
  assert.equal(fallback.status, 200)
  assert.equal(fallback.body.length, 3)
})

test('GET /api/workouts/:id retorna sessão com set_logs', async () => {
  useFakeDb((db) => {
    db.sessions.push(makeSession({ id: 12, week_number: 2 }))
    db.setLogs.push(
      {
        id: 41,
        session_id: 12,
        exercise_id: 'wall-sit',
        set_number: 2,
        weight_kg: null,
        reps: 12,
        duration_seconds: 45,
      },
      {
        id: 40,
        session_id: 12,
        exercise_id: 'wall-sit',
        set_number: 1,
        weight_kg: 10,
        reps: 10,
        duration_seconds: null,
      },
    )
  })

  const { status, body } = await api('/api/workouts/12')
  assert.equal(status, 200)
  assert.equal(body.id, 12)
  assert.deepEqual(
    body.set_logs.map((log) => log.id),
    [40, 41],
  )
  assert.equal('session_id' in body.set_logs[0], false)

  const notFound = await api('/api/workouts/99')
  assert.equal(notFound.status, 404)

  const invalid = await api('/api/workouts/abc')
  assert.equal(invalid.status, 400)
})

test('POST /api/workouts cria sessão com setDetails e completedSetsMap', async () => {
  const db = useFakeDb()

  const { status, body } = await api('/api/workouts', {
    method: 'POST',
    body: {
      workoutType: 'A',
      weekNumber: 2,
      durationSeconds: 900,
      clientId: CLIENT_ID,
      completedSetsMap: { 'wall-sit': [1, 2] },
      setDetails: [
        { exerciseId: 'wall-sit', setNumber: 1, weightKg: 12.5, reps: 12 },
        { exerciseId: 'wall-sit', setNumber: 2, durationSeconds: 45 },
      ],
    },
  })

  assert.equal(status, 201)
  assert.equal(body.id, 1)
  assert.equal(body.workout_type, 'A')
  assert.equal(body.week_number, 2)
  assert.equal(body.total_sets, 2)
  assert.equal(body.duration_seconds, 900)
  assert.equal(body.client_id, CLIENT_ID)
  assert.equal(db.setLogs.length, 2)
  assert.deepEqual(
    db.setLogs.map(
      ({ exercise_id, set_number, weight_kg, reps, duration_seconds }) => ({
        exercise_id,
        set_number,
        weight_kg,
        reps,
        duration_seconds,
      }),
    ),
    [
      {
        exercise_id: 'wall-sit',
        set_number: 1,
        weight_kg: 12.5,
        reps: 12,
        duration_seconds: null,
      },
      {
        exercise_id: 'wall-sit',
        set_number: 2,
        weight_kg: null,
        reps: null,
        duration_seconds: 45,
      },
    ],
  )
  assert.deepEqual(db.appState, { current_week: 2, last_workout: 'A' })
  assert.equal(db.releases, 1)
})

test('POST /api/workouts é idempotente para o mesmo clientId', async () => {
  const db = useFakeDb((db) => {
    db.sessions.push(
      makeSession({ id: 7, client_id: CLIENT_ID, total_sets: 1 }),
    )
  })

  const { status, body } = await api('/api/workouts', {
    method: 'POST',
    body: {
      workoutType: 'B',
      weekNumber: 3,
      clientId: CLIENT_ID,
      setDetails: [{ exerciseId: 'wall-sit', setNumber: 1, reps: 10 }],
    },
  })

  assert.equal(status, 200)
  assert.equal(body.id, 7)
  assert.equal(body.client_id, CLIENT_ID)
  assert.equal(body.workout_type, 'A')
  assert.equal(db.sessions.length, 1)
  assert.equal(db.setLogs.length, 0)
  assert.equal(db.appState.current_week, 1)
  assert.equal(db.releases, 1)
})

test('POST /api/workouts rejeita payloads inválidos', async () => {
  useFakeDb()

  const cases = [
    {
      body: {
        workoutType: 'C',
        weekNumber: 2,
        completedSetsMap: { 'wall-sit': [1] },
      },
      error: /workoutType/,
    },
    {
      body: {
        workoutType: 'A',
        weekNumber: 13,
        completedSetsMap: { 'wall-sit': [1] },
      },
      error: /weekNumber/,
    },
    {
      body: { workoutType: 'A', weekNumber: 2 },
      error: /completedSetsMap ou setDetails/,
    },
    {
      body: {
        workoutType: 'A',
        weekNumber: 2,
        clientId: 'nao-uuid',
        completedSetsMap: { 'wall-sit': [1] },
      },
      error: /clientId/,
    },
    {
      body: {
        workoutType: 'A',
        weekNumber: 2,
        setDetails: [{ exerciseId: 'wall-sit', setNumber: 0 }],
      },
      error: /setNumber/,
    },
    {
      body: {
        workoutType: 'A',
        weekNumber: 2,
        setDetails: [{ exerciseId: 'wall-sit', setNumber: 1, weightKg: -1 }],
      },
      error: /weightKg/,
    },
  ]

  for (const { body, error } of cases) {
    const response = await api('/api/workouts', { method: 'POST', body })
    assert.equal(response.status, 400)
    assert.match(response.body.error, error)
  }
})

test('DELETE /api/workouts/:id remove sessão e set_logs', async () => {
  const db = useFakeDb((db) => {
    db.sessions.push(makeSession({ id: 4 }))
    db.setLogs.push({
      id: 10,
      session_id: 4,
      exercise_id: 'wall-sit',
      set_number: 1,
      weight_kg: null,
      reps: 10,
      duration_seconds: null,
    })
  })

  const deleted = await api('/api/workouts/4', { method: 'DELETE' })
  assert.equal(deleted.status, 204)
  assert.equal(db.sessions.length, 0)
  assert.equal(db.setLogs.length, 0)

  const missing = await api('/api/workouts/4', { method: 'DELETE' })
  assert.equal(missing.status, 404)

  const invalid = await api('/api/workouts/abc', { method: 'DELETE' })
  assert.equal(invalid.status, 400)
})

test('GET /api/exercises/:exerciseId/last retorna o registro mais recente', async () => {
  useFakeDb((db) => {
    db.sessions.push(
      makeSession({
        id: 1,
        week_number: 1,
        completed_at: '2026-12-20T10:00:00.000Z',
      }),
      makeSession({
        id: 2,
        week_number: 2,
        completed_at: '2026-12-26T10:00:00.000Z',
      }),
    )
    db.setLogs.push(
      {
        id: 10,
        session_id: 1,
        exercise_id: 'wall-sit',
        set_number: 1,
        weight_kg: 5,
        reps: 10,
        duration_seconds: null,
      },
      {
        id: 11,
        session_id: 2,
        exercise_id: 'wall-sit',
        set_number: 2,
        weight_kg: 10,
        reps: 12,
        duration_seconds: 45,
      },
      {
        id: 12,
        session_id: 2,
        exercise_id: 'outro',
        set_number: 1,
        weight_kg: 20,
        reps: 8,
        duration_seconds: null,
      },
    )
  })

  const { status, body } = await api('/api/exercises/wall-sit/last')
  assert.equal(status, 200)
  assert.deepEqual(body, {
    id: 11,
    session_id: 2,
    exercise_id: 'wall-sit',
    set_number: 2,
    weight_kg: 10,
    reps: 12,
    duration_seconds: 45,
    completed_at: '2026-12-26T10:00:00.000Z',
    week_number: 2,
  })

  const missing = await api('/api/exercises/inexistente/last')
  assert.equal(missing.status, 404)
  assert.match(missing.body.error, /Nenhum registro encontrado/)

  const blank = await api('/api/exercises/%20/last')
  assert.equal(blank.status, 400)
})

test('GET /api/state e PATCH /api/state/week gerenciam o ciclo', async () => {
  const db = useFakeDb()

  const initial = await api('/api/state')
  assert.equal(initial.status, 200)
  assert.deepEqual(initial.body, { current_week: 1, last_workout: null })

  const updated = await api('/api/state/week', {
    method: 'PATCH',
    body: { week: 4 },
  })
  assert.equal(updated.status, 200)
  assert.equal(updated.body.current_week, 4)
  assert.equal(db.appState.current_week, 4)

  const invalid = await api('/api/state/week', {
    method: 'PATCH',
    body: { week: 13 },
  })
  assert.equal(invalid.status, 400)
  assert.match(invalid.body.error, /entre 1 e 12/)

  const fallback = useFakeDb()
  fallback.appState = null
  const defaultState = await api('/api/state')
  assert.equal(defaultState.status, 200)
  assert.deepEqual(defaultState.body, {
    current_week: 1,
    last_workout: null,
  })
})

test('POST /api/reset limpa treinos e reinicia o ciclo', async () => {
  const db = useFakeDb((db) => {
    db.appState = { current_week: 5, last_workout: 'B' }
    db.sessions.push(makeSession({ id: 1 }))
    db.setLogs.push({
      id: 1,
      session_id: 1,
      exercise_id: 'wall-sit',
      set_number: 1,
      weight_kg: null,
      reps: 10,
      duration_seconds: null,
    })
  })

  const { status } = await api('/api/reset', { method: 'POST' })
  assert.equal(status, 204)
  assert.deepEqual(db.sessions, [])
  assert.deepEqual(db.setLogs, [])
  assert.deepEqual(db.appState, { current_week: 1, last_workout: null })
  assert.equal(db.releases, 1)
})

test('POST /api/auth/register cria usuário e retorna token sem expor a senha', async () => {
  const db = useFakeDb()

  const response = await registerUser({
    email: '  Alice@Example.com ',
    name: '  Alice  ',
  })

  assert.equal(response.status, 201)
  assert.equal(typeof response.body.token, 'string')
  assert.equal(response.body.user.email, 'alice@example.com')
  assert.equal(response.body.user.name, 'Alice')
  assert.equal('password_hash' in response.body.user, false)
  assert.equal(db.users.length, 1)
  assert.match(db.users[0].password_hash, /^scrypt\$/)
  assert.notEqual(db.users[0].password_hash, 'secret123')

  const duplicate = await registerUser({ email: 'ALICE@example.com' })
  assert.equal(duplicate.status, 409)
  assert.match(duplicate.body.error, /já cadastrado/i)

  const shortPassword = await registerUser({
    email: 'outra@example.com',
    password: '12345',
  })
  assert.equal(shortPassword.status, 400)
  assert.match(shortPassword.body.error, /password/)

  const invalidEmail = await registerUser({ email: 'invalido' })
  assert.equal(invalidEmail.status, 400)
  assert.match(invalidEmail.body.error, /email/)
})

test('POST /api/auth/login autentica e GET /api/auth/me exige token válido', async () => {
  useFakeDb()
  const registered = await registerUser()
  const user = registered.body.user

  const login = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'ALICE@example.com', password: 'secret123' },
  })
  assert.equal(login.status, 200)
  assert.equal(typeof login.body.token, 'string')
  assert.equal(login.body.user.id, user.id)
  assert.equal('password_hash' in login.body.user, false)

  const wrongPassword = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'alice@example.com', password: 'errada' },
  })
  assert.equal(wrongPassword.status, 401)
  assert.match(wrongPassword.body.error, /Credenciais inválidas/)

  const unknownUser = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'ninguem@example.com', password: 'secret123' },
  })
  assert.equal(unknownUser.status, 401)

  const invalidPayload = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'alice@example.com' },
  })
  assert.equal(invalidPayload.status, 400)

  const me = await api('/api/auth/me', { token: login.body.token })
  assert.equal(me.status, 200)
  assert.deepEqual(me.body, {
    id: user.id,
    email: 'alice@example.com',
    name: 'Alice',
  })

  const withoutToken = await api('/api/auth/me')
  assert.equal(withoutToken.status, 401)
  assert.match(withoutToken.body.error, /Token/)

  const invalidToken = await api('/api/auth/me', { token: 'token-invalido' })
  assert.equal(invalidToken.status, 401)
})

test('treinos e exercícios associam user_id e preservam dados anônimos legados', async () => {
  useFakeDb((db) => {
    db.exercises.push(makeExercise({ id: 'wall-sit', name: 'Wall Sit' }))
    db.sessions.push(makeSession({ id: 1 }))
  })

  const alice = await registerUser({
    email: 'alice@example.com',
    name: 'Alice',
  })
  const bob = await registerUser({ email: 'bob@example.com', name: 'Bob' })
  const aliceToken = alice.body.token
  const bobToken = bob.body.token

  const exercise = await api('/api/exercises', {
    method: 'POST',
    token: aliceToken,
    body: { id: 'alice-squat', name: 'Agachamento Alice' },
  })
  assert.equal(exercise.status, 201)
  assert.equal(exercise.body.user_id, alice.body.user.id)

  const anonymousExercises = await api('/api/exercises')
  assert.deepEqual(
    anonymousExercises.body.map((item) => item.id),
    ['wall-sit'],
  )
  const aliceExercises = await api('/api/exercises', { token: aliceToken })
  assert.deepEqual(aliceExercises.body.map((item) => item.id).sort(), [
    'alice-squat',
    'wall-sit',
  ])
  const bobExercises = await api('/api/exercises', { token: bobToken })
  assert.deepEqual(
    bobExercises.body.map((item) => item.id),
    ['wall-sit'],
  )

  const workout = await api('/api/workouts', {
    method: 'POST',
    token: aliceToken,
    body: {
      workoutType: 'A',
      weekNumber: 2,
      completedSetsMap: { 'alice-squat': [1] },
    },
  })
  assert.equal(workout.status, 201)
  assert.equal(workout.body.user_id, alice.body.user.id)

  const anonymousWorkouts = await api('/api/workouts')
  assert.deepEqual(
    anonymousWorkouts.body.map((item) => item.id),
    [1],
  )
  const aliceWorkouts = await api('/api/workouts', { token: aliceToken })
  assert.deepEqual(
    aliceWorkouts.body.map((item) => item.id),
    [2, 1],
  )
  const bobWorkouts = await api('/api/workouts', { token: bobToken })
  assert.deepEqual(
    bobWorkouts.body.map((item) => item.id),
    [1],
  )
})

test('chamadas anônimas continuam funcionando sem Authorization', async () => {
  useFakeDb((db) => {
    db.exercises.push(makeExercise({ id: 'wall-sit', name: 'Wall Sit' }))
  })

  const created = await api('/api/workouts', {
    method: 'POST',
    body: {
      workoutType: 'A',
      weekNumber: 1,
      completedSetsMap: { 'wall-sit': [1] },
    },
  })
  assert.equal(created.status, 201)
  assert.equal(created.body.user_id, null)

  const list = await api('/api/workouts')
  assert.equal(list.status, 200)
  assert.equal(list.body.length, 1)

  const exercises = await api('/api/exercises')
  assert.equal(exercises.status, 200)
  assert.deepEqual(
    exercises.body.map((item) => item.id),
    ['wall-sit'],
  )
})

test('CRUD de rotinas funciona anonimamente com exercícios ordenados', async () => {
  const db = useFakeDb((db) => {
    db.exercises.push(
      makeExercise({ id: 'wall-sit', name: 'Wall Sit' }),
      makeExercise({ id: 'agachamento-livre', name: 'Agachamento Livre' }),
      makeExercise({ id: 'leg-press', name: 'Leg Press' }),
    )
  })

  const created = await api('/api/routines', {
    method: 'POST',
    body: {
      id: 'treino-a',
      name: 'Treino A',
      description: 'Foco em pernas',
      exercises: [
        { exerciseId: 'wall-sit', sets: 4, repsOrTime: '30-45s' },
        'agachamento-livre',
      ],
    },
  })
  assert.equal(created.status, 201)
  assert.equal(created.body.id, 'treino-a')
  assert.equal(created.body.user_id, null)
  assert.equal(created.body.is_archived, false)
  assert.deepEqual(
    created.body.exercises.map((item) => item.exercise_id),
    ['wall-sit', 'agachamento-livre'],
  )
  assert.equal(created.body.exercises[0].sets, 4)
  assert.equal(created.body.exercises[0].reps_or_time, '30-45s')
  assert.equal(created.body.exercises[0].sort_order, 0)
  assert.equal(created.body.exercises[1].sort_order, 1)

  const listed = await api('/api/routines')
  assert.equal(listed.status, 200)
  assert.deepEqual(
    listed.body.map((routine) => routine.id),
    ['treino-a'],
  )
  assert.equal(listed.body[0].exercises.length, 2)

  const detail = await api('/api/routines/treino-a')
  assert.equal(detail.status, 200)
  assert.equal(detail.body.name, 'Treino A')

  const patched = await api('/api/routines/treino-a', {
    method: 'PATCH',
    body: { name: 'Treino A2', description: null, sortOrder: 2 },
  })
  assert.equal(patched.status, 200)
  assert.equal(patched.body.name, 'Treino A2')
  assert.equal(patched.body.description, null)
  assert.equal(patched.body.sort_order, 2)
  assert.equal(patched.body.exercises.length, 2)

  const replaced = await api('/api/routines/treino-a/exercises', {
    method: 'PUT',
    body: {
      exercises: [
        { exerciseId: 'leg-press', sortOrder: 1, sets: 3, repsOrTime: '8-12' },
        { exerciseId: 'wall-sit', sortOrder: 0 },
      ],
    },
  })
  assert.equal(replaced.status, 200)
  assert.deepEqual(
    replaced.body.exercises.map((item) => item.exercise_id),
    ['wall-sit', 'leg-press'],
  )
  assert.equal(replaced.body.exercises[1].sets, 3)
  assert.equal(replaced.body.exercises[1].reps_or_time, '8-12')
  assert.ok(db.releases >= 2)

  const cleared = await api('/api/routines/treino-a/exercises', {
    method: 'PUT',
    body: { exercises: [] },
  })
  assert.equal(cleared.status, 200)
  assert.deepEqual(cleared.body.exercises, [])

  const deleted = await api('/api/routines/treino-a', { method: 'DELETE' })
  assert.equal(deleted.status, 204)
  assert.equal(db.routines[0].is_archived, true)

  const active = await api('/api/routines')
  assert.deepEqual(active.body, [])

  const withArchived = await api('/api/routines?includeArchived=true')
  assert.equal(withArchived.status, 200)
  assert.equal(withArchived.body.length, 1)
  assert.equal(withArchived.body[0].is_archived, true)
})

test('rotinas validam payloads e mantêm consistência em falhas', async () => {
  const db = useFakeDb((db) => {
    db.exercises.push(
      makeExercise({ id: 'wall-sit', name: 'Wall Sit' }),
      makeExercise({ id: 'agachamento-livre', name: 'Agachamento Livre' }),
    )
  })

  const withoutName = await api('/api/routines', {
    method: 'POST',
    body: { description: 'sem nome' },
  })
  assert.equal(withoutName.status, 400)
  assert.match(withoutName.body.error, /name/)

  const invalidId = await api('/api/routines', {
    method: 'POST',
    body: { id: '-invalido', name: 'Rotina' },
  })
  assert.equal(invalidId.status, 400)
  assert.match(invalidId.body.error, /id/)

  const missingExercises = await api('/api/routines', {
    method: 'POST',
    body: {
      id: 'r1',
      name: 'R1',
      exercises: [{ exerciseId: 'wall-sit' }, { exerciseId: 'inexistente' }],
    },
  })
  assert.equal(missingExercises.status, 400)
  assert.deepEqual(missingExercises.body.missing, ['inexistente'])
  assert.equal(db.routines.length, 0)

  const duplicatedExercise = await api('/api/routines', {
    method: 'POST',
    body: {
      id: 'r2',
      name: 'R2',
      exercises: ['wall-sit', 'wall-sit'],
    },
  })
  assert.equal(duplicatedExercise.status, 400)
  assert.match(duplicatedExercise.body.error, /duplicado/)

  const emptyPatch = await api('/api/routines/nao-existe', {
    method: 'PATCH',
    body: {},
  })
  assert.equal(emptyPatch.status, 400)
  assert.match(emptyPatch.body.error, /Nenhum campo válido/)

  const missingPatch = await api('/api/routines/nao-existe', {
    method: 'PATCH',
    body: { name: 'x' },
  })
  assert.equal(missingPatch.status, 404)

  const invalidRoutineId = await api('/api/routines/-invalido')
  assert.equal(invalidRoutineId.status, 400)

  const missingGet = await api('/api/routines/nao-existe')
  assert.equal(missingGet.status, 404)

  const missingDelete = await api('/api/routines/nao-existe', {
    method: 'DELETE',
  })
  assert.equal(missingDelete.status, 404)

  const missingReplacement = await api('/api/routines/nao-existe/exercises', {
    method: 'PUT',
    body: { exercises: [] },
  })
  assert.equal(missingReplacement.status, 404)

  const created = await api('/api/routines', {
    method: 'POST',
    body: { id: 'r3', name: 'R3', exercises: ['wall-sit'] },
  })
  assert.equal(created.status, 201)

  const conflict = await api('/api/routines', {
    method: 'POST',
    body: { id: 'r3', name: 'Outra' },
  })
  assert.equal(conflict.status, 409)

  const invalidReplacement = await api('/api/routines/r3/exercises', {
    method: 'PUT',
    body: {
      exercises: [
        { exerciseId: 'agachamento-livre' },
        { exerciseId: 'inexistente' },
      ],
    },
  })
  assert.equal(invalidReplacement.status, 400)
  assert.deepEqual(invalidReplacement.body.missing, ['inexistente'])

  const detail = await api('/api/routines/r3')
  assert.deepEqual(
    detail.body.exercises.map((item) => item.exercise_id),
    ['wall-sit'],
  )

  const missingBody = await api('/api/routines/r3/exercises', {
    method: 'PUT',
    body: {},
  })
  assert.equal(missingBody.status, 400)
})

test('rotinas filtram por usuário autenticado e isolam acessos', async () => {
  useFakeDb((db) => {
    db.exercises.push(makeExercise({ id: 'wall-sit', name: 'Wall Sit' }))
  })

  const alice = await registerUser({
    email: 'alice@example.com',
    name: 'Alice',
  })
  const bob = await registerUser({ email: 'bob@example.com', name: 'Bob' })
  const aliceToken = alice.body.token
  const bobToken = bob.body.token

  const aliceRoutine = await api('/api/routines', {
    method: 'POST',
    token: aliceToken,
    body: { name: 'Rotina Alice', exercises: ['wall-sit'] },
  })
  assert.equal(aliceRoutine.status, 201)
  assert.equal(aliceRoutine.body.user_id, alice.body.user.id)
  assert.match(
    aliceRoutine.body.id,
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  )

  const anonymousRoutine = await api('/api/routines', {
    method: 'POST',
    body: { name: 'Rotina Anônima' },
  })
  assert.equal(anonymousRoutine.status, 201)
  assert.equal(anonymousRoutine.body.user_id, null)

  const aliceList = await api('/api/routines', { token: aliceToken })
  assert.deepEqual(
    aliceList.body.map((routine) => routine.id),
    [aliceRoutine.body.id],
  )

  const bobList = await api('/api/routines', { token: bobToken })
  assert.deepEqual(bobList.body, [])

  const anonymousList = await api('/api/routines')
  assert.deepEqual(
    anonymousList.body.map((routine) => routine.id),
    [anonymousRoutine.body.id],
  )

  const aliceDetail = await api(`/api/routines/${aliceRoutine.body.id}`, {
    token: aliceToken,
  })
  assert.equal(aliceDetail.status, 200)

  const bobGet = await api(`/api/routines/${aliceRoutine.body.id}`, {
    token: bobToken,
  })
  assert.equal(bobGet.status, 404)

  const bobPatch = await api(`/api/routines/${aliceRoutine.body.id}`, {
    method: 'PATCH',
    token: bobToken,
    body: { name: 'Hack' },
  })
  assert.equal(bobPatch.status, 404)

  const bobReplace = await api(
    `/api/routines/${aliceRoutine.body.id}/exercises`,
    {
      method: 'PUT',
      token: bobToken,
      body: { exercises: [] },
    },
  )
  assert.equal(bobReplace.status, 404)

  const bobDelete = await api(`/api/routines/${aliceRoutine.body.id}`, {
    method: 'DELETE',
    token: bobToken,
  })
  assert.equal(bobDelete.status, 404)

  const aliceGetAnonymous = await api(
    `/api/routines/${anonymousRoutine.body.id}`,
    { token: aliceToken },
  )
  assert.equal(aliceGetAnonymous.status, 404)

  const aliceDelete = await api(`/api/routines/${aliceRoutine.body.id}`, {
    method: 'DELETE',
    token: aliceToken,
  })
  assert.equal(aliceDelete.status, 204)

  const active = await api('/api/routines', { token: aliceToken })
  assert.deepEqual(active.body, [])

  const withArchived = await api('/api/routines?includeArchived=true', {
    token: aliceToken,
  })
  assert.deepEqual(
    withArchived.body.map((routine) => routine.id),
    [aliceRoutine.body.id],
  )
  assert.equal(withArchived.body[0].is_archived, true)
})

test('erro inesperado no repositório retorna 500 pelo middleware global', async () => {
  useFakeDb()
  pool.query = async () => {
    throw new Error('falha inesperada')
  }
  const originalError = console.error
  console.error = () => {}

  try {
    const { status, body } = await api('/api/workouts')
    assert.equal(status, 500)
    assert.deepEqual(body, { error: 'Erro interno do servidor' })
  } finally {
    console.error = originalError
  }
})
