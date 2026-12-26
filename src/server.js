import { env, validateEnv } from './config/env.js'
import { app } from './app.js'

validateEnv()

app.listen(env.port, () => {
  console.log(`IsoHome API rodando na porta ${env.port}`)
  console.log(`Documentação (Swagger UI): http://localhost:${env.port}/docs`)
})
