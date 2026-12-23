import 'dotenv/config'

export const env = {
  port: Number(process.env.PORT) || 3333,
  databaseUrl: process.env.DATABASE_URL,
  corsOrigin: process.env.CORS_ORIGIN,
}

export function validateEnv() {
  if (!env.databaseUrl) {
    console.warn(
      '[env] DATABASE_URL não está definida. A API vai iniciar, mas os ' +
        'endpoints que acessam o banco vão falhar. Copie .env.example para ' +
        '.env e configure a conexão.',
    )
  }
}
