import { readFileSync } from 'node:fs'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import swaggerUi from 'swagger-ui-express'
import { parse as parseYaml } from 'yaml'
import { rateLimit } from 'express-rate-limit'
import { pool } from './config/db.js'
import { env } from './config/env.js'
import { errorHandler } from './middlewares/errorHandler.js'
import workoutRoutes from './routes/workoutRoutes.js'
import exerciseRoutes from './routes/exerciseRoutes.js'
import authRoutes from './routes/authRoutes.js'
import routineRoutes from './routes/routineRoutes.js'

const openApiSpec = parseYaml(
  readFileSync(new URL('../docs/openapi.yaml', import.meta.url), 'utf8'),
)

export const app = express()

// Em produção (Render e similares) o IP real chega via X-Forwarded-For.
app.set('trust proxy', 1)

// O único HTML servido é o Swagger UI em /docs (scripts são same-origin).
// Removemos upgrade-insecure-requests para os assets funcionarem em http local.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        'upgrade-insecure-requests': null,
      },
    },
  }),
)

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

app.use(
  '/docs',
  swaggerUi.serve,
  swaggerUi.setup(openApiSpec, {
    customSiteTitle: 'IsoHome API — Documentação',
  }),
)

// workoutRoutes primeiro: ele expõe GET /exercises/:exerciseId/last,
// que deve ser resolvido antes de GET /exercises/:exerciseId.
app.use('/api', authRoutes)
app.use('/api', workoutRoutes)
app.use('/api', exerciseRoutes)
app.use('/api', routineRoutes)

app.use(errorHandler)
