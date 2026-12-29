import 'dotenv/config'

export const env = {
  port: Number(process.env.PORT) || 3333,
  databaseUrl: process.env.DATABASE_URL,
  corsOrigin: process.env.CORS_ORIGIN,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '30d',
}

export function validateEnv() {
  if (!env.databaseUrl) {
    console.warn(
      '[env] DATABASE_URL não está definida. A API vai iniciar, mas os ' +
        'endpoints que acessam o banco vão falhar. Copie .env.example para ' +
        '.env e configure a conexão.',
    )
  }

  if (!env.jwtSecret) {
    console.warn(
      '[env] JWT_SECRET não está definida. As rotas de autenticação e os ' +
        'recursos protegidos ficarão indisponíveis. Define uma chave longa ' +
        'e aleatória no .env (ex.: openssl rand -hex 32).',
    )
  }
}
