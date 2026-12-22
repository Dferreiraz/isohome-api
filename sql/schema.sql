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