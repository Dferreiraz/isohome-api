import { pool } from '../config/db.js'

const PUBLIC_COLUMNS = 'id, name, email, created_at, updated_at'

export async function createUser({ name, email, passwordHash }) {
  const result = await pool.query(
    `INSERT INTO users (name, email, password_hash)
     VALUES ($1, $2, $3)
     ON CONFLICT (email) DO NOTHING
     RETURNING ${PUBLIC_COLUMNS}`,
    [name ?? null, email, passwordHash],
  )
  return result.rows[0] ?? null
}

export async function findUserByEmail(email) {
  const result = await pool.query(
    `SELECT id, name, email, password_hash, created_at, updated_at
     FROM users
     WHERE email = $1`,
    [email],
  )
  return result.rows[0] ?? null
}

export async function findUserById(id) {
  const result = await pool.query(
    `SELECT ${PUBLIC_COLUMNS}
     FROM users
     WHERE id = $1`,
    [id],
  )
  return result.rows[0] ?? null
}
