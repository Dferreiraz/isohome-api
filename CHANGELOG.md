# Changelog

Todas as mudanças relevantes deste projeto são documentadas neste arquivo.

## [1.4.0] - 2026-12-29

### Added

- Autenticação multiusuário opcional via JWT Bearer (`Authorization: Bearer <token>`) sem cookies, com senhas protegidas por `crypto.scrypt` + `timingSafeEqual`.
- Endpoints `POST /api/auth/register`, `POST /api/auth/login` e `GET /api/auth/me`.
- CRUD de rotinas personalizadas (`/api/routines`), incluindo `PUT /api/routines/:routineId/exercises` transacional e listagem com exercícios ordenados.
- Tabelas `users`, `routines` e `routine_exercises`, além de `user_id` opcional em `workout_sessions` e `exercises`.
- Variáveis de ambiente `JWT_SECRET` e `JWT_EXPIRES_IN` (padrão `30d`).
- Testes de integração para autenticação, rotinas, isolamento por usuário e compatibilidade das chamadas anônimas.

### Changed

- `optionalAuth` aplicado às rotas de treinos, exercícios e rotinas; operações autenticadas associam `user_id` sem quebrar os contratos anônimos da v1.3.0.
- `docs/openapi.yaml` atualizado para `1.4.0` com `bearerAuth`, rotas de autenticação e rotinas.
- `README.md` e `.env.example` documentam autenticação, rotinas e configuração do JWT.

## [1.3.0] - 2026-12-26

### Added

- Swagger UI em `GET /docs` servindo `docs/openapi.yaml` (`swagger-ui-express` + `yaml`).
- Testes de integração das rotas principais com Node Test Runner e stub do pool PostgreSQL (sem banco real).
- Script `test:coverage` (`node --test --experimental-test-coverage`).
- `.nvmrc` fixando Node 22 e `CONTRIBUTING.md` com fluxo local e padrão de commits.

### Changed

- `src/utils/validation.js` dividido em `src/utils/parsers.js`, `src/utils/workoutValidation.js` e `src/utils/exerciseValidation.js`.
- Criação do app Express extraída para `src/app.js`, mantendo `src/server.js` como bootstrap.
- `docs/openapi.yaml` atualizado para a versão `1.3.0` e `README.md` com link para o Swagger UI em produção.

## [1.2.0] - 2026-12-23

### Added

- CRUD de exercícios customizados e alternativas (`/api/exercises`).
- Tabelas `exercises` e `exercise_alternatives`, com migração idempotente.
- ESLint (flat config) + Prettier, com scripts `lint`, `format` e `format:check`.
- CI no GitHub Actions (`.github/workflows/ci.yml`).
- `helmet`, `express-rate-limit` e CORS com allowlist opcional (`CORS_ORIGIN`).
- Validação de variáveis de ambiente no startup (`src/config/env.js`).
- `LICENSE` MIT, `.editorconfig` e metadados completos do `package.json`.

### Changed

- Script `dev` passou a usar `node --watch` (sem `nodemon`).
- Camada de acesso a dados extraída para `src/repositories/`.

## [1.1.0] - 2026-12-22

### Added

- Duração da sessão de treino (`duration_seconds`).
- Métricas por série: `weight_kg`, `reps` e `duration_seconds`.
- Suporte a `setDetails` no `POST /api/workouts`, retrocompatível com `completedSetsMap`.
- `GET /api/workouts/:id` com as séries detalhadas.
- `GET /api/exercises/:exerciseId/last` para progressão de carga.
