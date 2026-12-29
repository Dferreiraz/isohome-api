CREATE TABLE IF NOT EXISTS app_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  current_week INTEGER NOT NULL DEFAULT 1,
  last_workout TEXT
);

INSERT INTO app_state (id, current_week, last_workout)
VALUES (1, 1, NULL)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS workout_sessions (
  id SERIAL PRIMARY KEY,
  workout_type TEXT NOT NULL,
  week_number INTEGER NOT NULL,
  total_sets INTEGER NOT NULL,
  duration_seconds INTEGER,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  client_id UUID UNIQUE
);

CREATE TABLE IF NOT EXISTS set_logs (
  id SERIAL PRIMARY KEY,
  session_id INTEGER NOT NULL REFERENCES workout_sessions (id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL,
  set_number INTEGER NOT NULL,
  weight_kg NUMERIC(6,2),
  reps INTEGER,
  duration_seconds INTEGER
);

-- Migração segura para bancos já existentes (retrocompatível):
-- adiciona client_id e garante o índice único usado pelo ON CONFLICT.
ALTER TABLE workout_sessions ADD COLUMN IF NOT EXISTS client_id UUID;
CREATE UNIQUE INDEX IF NOT EXISTS workout_sessions_client_id_key ON workout_sessions (client_id);

-- Migração v1.1: duração da sessão e detalhes por série (carga, repetições e duração).
ALTER TABLE workout_sessions ADD COLUMN IF NOT EXISTS duration_seconds INTEGER;
ALTER TABLE set_logs ADD COLUMN IF NOT EXISTS weight_kg NUMERIC(6,2);
ALTER TABLE set_logs ADD COLUMN IF NOT EXISTS reps INTEGER;
ALTER TABLE set_logs ADD COLUMN IF NOT EXISTS duration_seconds INTEGER;

-- v1.2: catálogo de exercícios customizados e alternativas (substituições).
CREATE TABLE IF NOT EXISTS exercises (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  muscle_group TEXT,
  equipment TEXT,
  default_sets INTEGER,
  default_reps_or_time TEXT,
  is_isometric BOOLEAN DEFAULT FALSE,
  is_archived BOOLEAN DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS exercise_alternatives (
  exercise_id TEXT NOT NULL REFERENCES exercises (id) ON DELETE CASCADE,
  alternative_id TEXT NOT NULL REFERENCES exercises (id) ON DELETE CASCADE,
  PRIMARY KEY (exercise_id, alternative_id),
  CHECK (exercise_id <> alternative_id)
);

-- Migração v1.2 idempotente para bancos já existentes no Neon.
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS muscle_group TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS equipment TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS default_sets INTEGER;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS default_reps_or_time TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS is_isometric BOOLEAN DEFAULT FALSE;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT FALSE;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
CREATE INDEX IF NOT EXISTS exercises_is_archived_idx ON exercises (is_archived);
CREATE INDEX IF NOT EXISTS exercise_alternatives_alternative_id_idx ON exercise_alternatives (alternative_id);

-- v1.4: autenticação multiusuário e rotinas personalizadas.
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE workout_sessions
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users (id) ON DELETE SET NULL;
ALTER TABLE exercises
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS workout_sessions_user_id_idx ON workout_sessions (user_id);
CREATE INDEX IF NOT EXISTS exercises_user_id_idx ON exercises (user_id);

CREATE TABLE IF NOT EXISTS routines (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES users (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  sort_order INTEGER DEFAULT 0,
  is_archived BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS routine_exercises (
  routine_id TEXT NOT NULL REFERENCES routines (id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises (id) ON DELETE CASCADE,
  sort_order INTEGER DEFAULT 0,
  sets INTEGER,
  reps_or_time TEXT,
  PRIMARY KEY (routine_id, exercise_id)
);

CREATE INDEX IF NOT EXISTS routines_user_id_idx ON routines (user_id);
CREATE INDEX IF NOT EXISTS routine_exercises_exercise_id_idx ON routine_exercises (exercise_id);