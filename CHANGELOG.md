# Changelog

Todas as mudanças relevantes deste projeto são documentadas neste arquivo.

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
