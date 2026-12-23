import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { pool } from './config/db.js'
import { env, validateEnv } from './config/env.js'
import { errorHandler } from './middlewares/errorHandler.js'
import workoutRoutes from './routes/workoutRoutes.js'
import exerciseRoutes from './routes/exerciseRoutes.js'

validateEnv()

const app = express()

// Em produção (Render e similares) o IP real chega via X-Forwarded-For.
app.set('trust proxy', 1)

app.use(helmet())

const corsOrigin = env.corsOrigin
  ? env.corsOrigin
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean)
  : undefined

app.use(cors(corsOrigin ? { origin: corsOrigin } : undefined))
app.use(express.json())

// Limite generoso: protege contra abuso sem atrapalhar o uso normal do app.
app.use(
  rateLimit({
    windowMs: 60 * 1000,
    limit: 300,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Muitas requisições, tente novamente em instantes' },
  }),
)

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1')
    return res.json({ status: 'ok', database: 'connected' })
  } catch (error) {
    console.error('Healthcheck falhou:', error)
    return res.status(500).json({ status: 'error', database: 'disconnected' })
  }
})

// workoutRoutes primeiro: ele expõe GET /exercises/:exerciseId/last,
// que deve ser resolvido antes de GET /exercises/:exerciseId.
app.use('/api', workoutRoutes)
app.use('/api', exerciseRoutes)

app.use(errorHandler)

app.listen(env.port, () => {
  console.log(`IsoHome API rodando na porta ${env.port}`)
})
