import { after, afterEach, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { app } from '../src/app.js'
import { pool } from '../src/config/db.js'

const CLIENT_ID = '123e4567-e89b-12d3-a456-426614174000'
const originalQuery = pool.query
const originalConnect = pool.connect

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
    now: '2026-12-26T12:00:00.000Z',
    releases: 0,
  }

  const ok = (rows = []) => ({ rows, rowCount: rows.length })
  const nextId = (rows) =>
    rows.reduce((max, row) => Math.max(max, row.id), 0) + 1
  const findExercise = (id) =>
    db.exercises.find((exercise) => exercise.id === id)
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
      }
      db.sessions.push(session)
      return ok([{ ...session }])
    }

    if (
      q.startsWith(
        'SELECT id, workout_type, week_number, total_sets, duration_seconds, completed_at, client_id FROM workout_sessions WHERE client_id = $1',
      )
    ) {
      const session = db.sessions.find((item) => item.client_id === params[0])
      return ok(session ? [{ ...session }] : [])
    }

    if (
      q.startsWith(
        'SELECT id, workout_type, week_number, total_sets, duration_seconds, completed_at FROM workout_sessions ORDER BY id DESC LIMIT $1',
      )
    ) {
      const limit = Number(params[0])
      const rows = [...db.sessions]
        .sort((a, b) => b.id - a.id)
        .slice(0, limit)
        .map((session) => ({
          id: session.id,
          workout_type: session.workout_type,
          week_number: session.week_number,
          total_sets: session.total_sets,
          duration_seconds: session.duration_seconds,
          completed_at: session.completed_at,
        }))
      return ok(rows)
    }

    if (
      q.startsWith(
        'SELECT id, workout_type, week_number, total_sets, duration_seconds, completed_at, client_id FROM workout_sessions WHERE id = $1',
      )
    ) {
      const session = db.sessions.find((item) => item.id === Number(params[0]))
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

    if (q === 'DELETE FROM workout_sessions WHERE id = $1 RETURNING id') {
      const id = Number(params[0])
      const index = db.sessions.findIndex((session) => session.id === id)
      if (index === -1) return ok()
      db.sessions.splice(index, 1)
      db.setLogs = db.setLogs.filter((log) => log.session_id !== id)
      return ok([{ id }])
    }

    if (
      q.startsWith('SELECT sl.id, sl.session_id, sl.exercise_id, sl.set_number')
    ) {
      const rows = db.setLogs
        .filter((log) => log.exercise_id === params[0])
        .map((log) => {
          const session = db.sessions.find((item) => item.id === log.session_id)
          if (!session) return null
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
        'SELECT * FROM exercises WHERE $1::boolean OR COALESCE(is_archived, false) = false ORDER BY name ASC, id ASC',
      )
    ) {
      const includeArchived = Boolean(params[0])
      const rows = db.exercises
        .filter((exercise) => includeArchived || exercise.is_archived !== true)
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
        created_at: db.now,
        updated_at: db.now,
      }
      db.exercises.push(exercise)
      return ok([{ ...exercise }])
    }

    const updateMatch = q.match(
      /^UPDATE exercises SET (.+), updated_at = NOW\(\) WHERE id = \$(\d+) RETURNING \*$/,
    )
    if (updateMatch) {
      const [, assignments, idPlaceholder] = updateMatch
      const exercise = findExercise(params[Number(idPlaceholder) - 1])
      if (!exercise) return ok()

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
      'UPDATE exercises SET is_archived = true, updated_at = NOW() WHERE id = $1 RETURNING id'
    ) {
      const exercise = findExercise(params[0])
      if (!exercise) return ok()
      exercise.is_archived = true
      exercise.updated_at = db.now
      return ok([{ id: exercise.id }])
    }

    if (q === 'SELECT id FROM exercises WHERE id = $1') {
      const exercise = findExercise(params[0])
      return ok(exercise ? [{ id: exercise.id }] : [])
    }

    if (q === 'SELECT id FROM exercises WHERE id = ANY($1::text[])') {
      const ids = new Set(params[0] || [])
      const rows = db.exercises
        .filter((exercise) => ids.has(exercise.id))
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

async function api(path, { method = 'GET', body } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers:
      body === undefined ? undefined : { 'content-type': 'application/json' },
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
  assert.match(init, /"version": "1\.3\.0"/)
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
