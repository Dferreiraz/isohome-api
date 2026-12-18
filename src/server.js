import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { pool } from './config/db.js'
import workoutRoutes from './routes/workoutRoutes.js'

const app = express()
const PORT = process.env.PORT || 3333

app.use(cors())
app.use(express.json())

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1')
    return res.json({ status: 'ok', database: 'connected' })
  } catch (error) {
    console.error('Healthcheck falhou:', error)
    return res.status(500).json({ status: 'error', database: 'disconnected' })
  }
})

app.use('/api', workoutRoutes)

app.use((err, req, res, next) => {
  console.error('Erro não tratado:', err)
  return res.status(500).json({ error: 'Erro interno do servidor' })
})

app.listen(PORT, () => {
  console.log(`IsoHome API rodando na porta ${PORT}`)
})