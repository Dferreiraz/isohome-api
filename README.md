# 🏋️ IsoHome API

<h3 align="center">API REST para gerenciamento de treinos, sessões e histórico do aplicativo IsoHome.</h3>

<p align="center">
  <a href="https://github.com/Dferreiraz/isohome-api/actions/workflows/ci.yml">
    <img src="https://github.com/Dferreiraz/isohome-api/actions/workflows/ci.yml/badge.svg" alt="CI"/>
  </a>
  <a href="https://isohome-api.onrender.com/health">
    <img src="https://img.shields.io/badge/health-check-success?style=for-the-badge" alt="Health Check"/>
  </a>
  <a href="https://isohome-api.onrender.com/docs">
    <img src="https://img.shields.io/badge/docs-Swagger%20UI-85EA2D?style=for-the-badge&logo=swagger&logoColor=black" alt="Swagger UI"/>
  </a>
  <img src="https://img.shields.io/badge/license-MIT-green?style=for-the-badge" alt="Licença MIT"/>
  <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js"/>
  <img src="https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white" alt="Express"/>
  <img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL"/>
</p>

<p align="center">
  <a href="#sobre-o-projeto">📖 Sobre</a> •
  <a href="#funcionalidades">⚙️ Funcionalidades</a> •
  <a href="#tecnologias">🛠 Tecnologias</a> •
  <a href="#arquitetura">🏗 Arquitetura</a> •
  <a href="#endpoints">🔗 Endpoints</a> •
  <a href="#execução-local">🚀 Execução</a> •
  <a href="#autor">👨‍💻 Autor</a>
</p>

---

## 📖 Sobre o projeto

A **IsoHome API** é uma API REST desenvolvida para atuar como back-end do aplicativo mobile [IsoHome](https://github.com/Dferreiraz/isohome-app), oferecendo uma camada centralizada para gerenciamento e persistência dos dados de treinamento.

A aplicação é responsável por gerenciar o estado do ciclo de treinamento, armazenar sessões concluídas e disponibilizar o histórico de atividades, utilizando PostgreSQL como banco de dados relacional.

O projeto foi desenvolvido com foco no aprofundamento de conhecimentos em desenvolvimento back-end, explorando a construção de APIs REST, integração com banco de dados, organização em camadas e operações transacionais.

### 🌐 Produção

- **API:** https://isohome-api.onrender.com
- **Documentação interativa (Swagger UI):** [https://isohome-api.onrender.com/docs](https://isohome-api.onrender.com/docs)
- **Health check:** https://isohome-api.onrender.com/health

### 📱 Integração com o isohome-app

O aplicativo funciona **offline-first**: as sessões de treino são registradas localmente no dispositivo e sincronizadas com a API quando há conexão. Para evitar duplicidade em reenvios, cada sessão carrega um `client_id` (UUID) gerado no app; a API usa esse identificador com `ON CONFLICT (client_id) DO NOTHING`, tornando a operação **idempotente** — o mesmo payload pode ser enviado várias vezes sem criar sessões ou séries duplicadas.

---

## ⚙️ Funcionalidades

### 📊 Gerenciamento do ciclo de treinamento

Consulta e atualização do estado do ciclo, permitindo acompanhar a semana atual do programa de treinamento e as informações relacionadas ao último treino realizado.

### 🏋️ Registro de sessões

Armazenamento das sessões de treinamento concluídas, incluindo o tipo de treino, a semana correspondente e os registros de séries executadas.

### 📚 Histórico de atividades

Consulta das sessões registradas, com suporte à limitação da quantidade de resultados retornados por meio de parâmetros de consulta.

### 🔄 Operações transacionais

Utilização de transações SQL para garantir a consistência durante o registro de sessões e seus respectivos registros de séries, utilizando `BEGIN`, `COMMIT` e `ROLLBACK`.

### 🗑️ Gerenciamento de registros

Remoção de sessões de treinamento, com exclusão automática dos registros relacionados por meio de `ON DELETE CASCADE`.

### 🔐 Autenticação opcional (v1.4)

Cadastro, login e consulta do usuário autenticado via JWT Bearer (`Authorization: Bearer <token>`), sem cookies. As senhas usam `crypto.scrypt` com comparação em tempo constante (`timingSafeEqual`). O token é obrigatório apenas em `/api/auth/me` e nos recursos por usuário; os endpoints existentes continuam funcionando sem token, preservando a compatibilidade com a v1.3.0.

### 🏋️ Rotinas personalizadas (v1.4)

CRUD de rotinas (`/api/routines`) com lista ordenada de exercícios, soft delete (`is_archived`) e substituição transacional da lista via `PUT /api/routines/:routineId/exercises`. Quando autenticado, cada rotina fica associada ao `user_id` do token; sem token, as rotinas são anônimas (`user_id` nulo).

### ❤️ Healthcheck

Endpoint dedicado à verificação do funcionamento da API e da conectividade com o banco de dados PostgreSQL.

---

## 🛠 Tecnologias

### Back-End

- [Node.js 22](https://nodejs.org/) — Ambiente de execução JavaScript (versão fixada em `.nvmrc`).
- [Express 5](https://expressjs.com/) — Framework para construção da API REST.

### Banco de dados

- [PostgreSQL](https://www.postgresql.org/) — Banco de dados relacional.
- [node-postgres (pg)](https://node-postgres.com/) — Cliente PostgreSQL para Node.js, com gerenciamento de conexões por Pool.

### Recursos e bibliotecas

- [CORS](https://github.com/expressjs/cors) — Controle de acesso entre diferentes origens (com allowlist opcional via `CORS_ORIGIN`).
- [Helmet](https://helmetjs.github.io/) — Cabeçalhos HTTP de segurança.
- [express-rate-limit](https://express-rate-limit.mintlify.app/) — Limitação de requisições por IP.
- [dotenv](https://github.com/motdotla/dotenv) — Gerenciamento de variáveis de ambiente.
- [Node.js crypto](https://nodejs.org/api/crypto.html) — Hash de senhas com `scrypt` e JWT HS256 com `timingSafeEqual`.
- [Swagger UI Express](https://github.com/scottie1984/swagger-ui-express) + [yaml](https://eemeli.org/yaml/) — Documentação interativa em `/docs` a partir de `docs/openapi.yaml`.
- [ESLint](https://eslint.org/) + [Prettier](https://prettier.io/) — Lint e formatação.
- [Node Test Runner](https://nodejs.org/api/test.html) — Testes unitários e de integração com `node --test` e cobertura.

---

## 🏗 Arquitetura

A IsoHome API utiliza uma organização em camadas para separar as responsabilidades da aplicação e facilitar a manutenção do código.

A estrutura contempla os seguintes componentes:

- **Config:** configuração e gerenciamento da conexão com o banco de dados e das variáveis de ambiente.
- **App/Bootstrap:** `src/app.js` monta o Express (middlewares, Swagger UI e rotas); `src/server.js` valida o ambiente e inicia o servidor.
- **Controllers:** orquestração das requisições e gerenciamento das respostas HTTP.
- **Repositories:** acesso ao banco, concentrando as queries SQL e as transações.
- **Middlewares:** autenticação opcional/obrigatória (`auth.js`) e tratamento centralizado de erros.
- **Utils:** helpers genéricos de parsing (`parsers.js`), validações de domínio (`workoutValidation.js`, `exerciseValidation.js`, `routineValidation.js`, `authValidation.js`), hash de senhas (`password.js`) e JWT (`jwt.js`).
- **Routes:** definição e organização dos endpoints da API.
- **Testes:** unitários da validação e de integração das rotas com stub do pool PostgreSQL (sem banco real).
- **SQL:** scripts responsáveis pela estruturação do banco de dados.

### Estrutura do projeto

```text
isohome-api/
├── .github/
│   └── workflows/
│       └── ci.yml
├── docs/
│   ├── isohome-api.postman_collection.json
│   └── openapi.yaml
├── sql/
│   └── schema.sql
├── src/
│   ├── config/
│   │   ├── db.js
│   │   └── env.js
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── exerciseController.js
│   │   ├── routineController.js
│   │   └── workoutController.js
│   ├── middlewares/
│   │   ├── auth.js
│   │   └── errorHandler.js
│   ├── repositories/
│   │   ├── exerciseRepository.js
│   │   ├── routineRepository.js
│   │   ├── userRepository.js
│   │   └── workoutRepository.js
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── exerciseRoutes.js
│   │   ├── routineRoutes.js
│   │   └── workoutRoutes.js
│   ├── utils/
│   │   ├── authValidation.js
│   │   ├── exerciseValidation.js
│   │   ├── jwt.js
│   │   ├── parsers.js
│   │   ├── password.js
│   │   ├── routineValidation.js
│   │   └── workoutValidation.js
│   ├── app.js
│   └── server.js
├── test/
│   ├── api.integration.test.js
│   ├── authUtils.test.js
│   └── exerciseController.test.js
├── .editorconfig
├── .env.example
├── .gitignore
├── .nvmrc
├── .prettierignore
├── .prettierrc
├── CHANGELOG.md
├── CONTRIBUTING.md
├── eslint.config.js
├── LICENSE
└── package.json
```

---

## 🔗 Endpoints

A API disponibiliza endpoints para consulta e gerenciamento do estado do ciclo de treinamento e das sessões realizadas.

| Método | Endpoint | Descrição |
|:---:|---|---|
| `GET` | `/health` | Verifica o funcionamento da API e a conexão com o banco. |
| `GET` | `/docs` | Swagger UI com a especificação OpenAPI. |
| `GET` | `/api/state` | Consulta o estado atual do ciclo de treinamento. |
| `PATCH` | `/api/state/week` | Atualiza a semana atual do ciclo (1 a 12). |
| `GET` | `/api/workouts` | Consulta o histórico de sessões. |
| `GET` | `/api/workouts/:id` | Consulta uma sessão com o detalhe das séries registradas. |
| `POST` | `/api/workouts` | Registra uma nova sessão de treinamento. |
| `DELETE` | `/api/workouts/:id` | Remove uma sessão e seus registros relacionados. |
| `GET` | `/api/exercises` | Lista exercícios ativos (aceita `?includeArchived=true`). |
| `POST` | `/api/exercises` | Cria um exercício customizado. |
| `GET` | `/api/exercises/:exerciseId` | Consulta um exercício e suas alternativas. |
| `PATCH` | `/api/exercises/:exerciseId` | Atualiza parcialmente um exercício. |
| `DELETE` | `/api/exercises/:exerciseId` | Arquiva um exercício (soft delete). |
| `PUT` | `/api/exercises/:exerciseId/alternatives` | Substitui a lista de alternativas do exercício. |
| `GET` | `/api/exercises/:exerciseId/last` | Consulta o último registro de um exercício (progressão de carga). |
| `POST` | `/api/auth/register` | Cadastra usuário e retorna `{ token, user }`. |
| `POST` | `/api/auth/login` | Autentica usuário e retorna `{ token, user }`. |
| `GET` | `/api/auth/me` | Retorna o usuário autenticado (exige Bearer token). |
| `GET` | `/api/routines` | Lista rotinas ativas (`?includeArchived=true` inclui arquivadas) com exercícios ordenados. |
| `POST` | `/api/routines` | Cria uma rotina, opcionalmente com exercícios. |
| `GET` | `/api/routines/:routineId` | Consulta uma rotina com seus exercícios. |
| `PATCH` | `/api/routines/:routineId` | Atualiza parcialmente uma rotina. |
| `DELETE` | `/api/routines/:routineId` | Arquiva uma rotina (soft delete). |
| `PUT` | `/api/routines/:routineId/exercises` | Substitui transacionalmente a lista ordenada de exercícios. |

### Exemplos de requisições

**Atualização da semana atual**

`PATCH /api/state/week`

```json
{
  "week": 2
}
```

**Registro de uma sessão de treinamento**

`POST /api/workouts`

```json
{
  "workoutType": "A",
  "weekNumber": 2,
  "completedSetsMap": {
    "wall-sit": [1, 2, 3, 4]
  }
}
```

**Registro de uma sessão com detalhes por série (v1.1)**

`POST /api/workouts`

```json
{
  "workoutType": "B",
  "weekNumber": 3,
  "durationSeconds": 1560,
  "setDetails": [
    {
      "exerciseId": "wall-sit",
      "setNumber": 1,
      "weightKg": 12.5,
      "reps": 12,
      "durationSeconds": 45
    }
  ]
}
```

`completedSetsMap` continua aceito para clientes antigos, e os campos `durationSeconds`, `weightKg`, `reps` e `durationSeconds` (por série) são opcionais.

**Consulta do histórico com limite de resultados**

`GET /api/workouts?limit=30`

**Consulta de uma sessão com suas séries**

`GET /api/workouts/12`

**Consulta do último registro de um exercício**

`GET /api/exercises/wall-sit/last`

**Criação de um exercício customizado (v1.2)**

`POST /api/exercises`

```json
{
  "id": "wall-sit-custom",
  "name": "Wall Sit Custom",
  "muscleGroup": "pernas",
  "equipment": "nenhum",
  "defaultSets": 4,
  "defaultRepsOrTime": "30-45s",
  "isIsometric": true,
  "notes": "Isometria contra a parede"
}
```

**Atualização parcial de um exercício**

`PATCH /api/exercises/wall-sit-custom`

```json
{
  "defaultSets": 5,
  "notes": "Aumentar 10s por semana"
}
```

**Substituição das alternativas**

`PUT /api/exercises/wall-sit-custom/alternatives`

```json
{
  "alternativeIds": ["wall-sit", "agachamento-livre"]
}
```

**Listagem incluindo exercícios arquivados**

`GET /api/exercises?includeArchived=true`

**Cadastro de usuário (v1.4)**

`POST /api/auth/register`

```json
{
  "name": "Alice",
  "email": "alice@example.com",
  "password": "secret123"
}
```

**Login**

`POST /api/auth/login`

```json
{
  "email": "alice@example.com",
  "password": "secret123"
}
```

Ambos retornam `{ "token": "<jwt>", "user": { "id": "...", "name": "...", "email": "..." } }`. Envie o token nas rotas autenticadas com `Authorization: Bearer <jwt>`.

**Criação de rotina personalizada (v1.4)**

`POST /api/routines` (com ou sem `Authorization`)

```json
{
  "id": "treino-a",
  "name": "Treino A",
  "description": "Foco em pernas",
  "exercises": [
    { "exerciseId": "wall-sit", "sets": 4, "repsOrTime": "30-45s" },
    "agachamento-livre"
  ]
}
```

**Substituição ordenada dos exercícios da rotina**

`PUT /api/routines/treino-a/exercises`

```json
{
  "exercises": [
    { "exerciseId": "wall-sit", "sortOrder": 0, "sets": 4 },
    { "exerciseId": "leg-press", "sortOrder": 1, "sets": 3, "repsOrTime": "8-12" }
  ]
}
```

### Exemplos de resposta

**Sessão criada** (`POST /api/workouts` → `201`)

```json
{
  "id": 12,
  "workout_type": "A",
  "week_number": 2,
  "total_sets": 4,
  "duration_seconds": 1560,
  "completed_at": "2026-12-23T12:00:00.000Z",
  "client_id": "123e4567-e89b-12d3-a456-426614174000"
}
```

**Sessão com séries detalhadas** (`GET /api/workouts/12` → `200`)

```json
{
  "id": 12,
  "workout_type": "A",
  "week_number": 2,
  "total_sets": 2,
  "duration_seconds": 1560,
  "completed_at": "2026-12-23T12:00:00.000Z",
  "client_id": null,
  "set_logs": [
    {
      "id": 40,
      "exercise_id": "wall-sit",
      "set_number": 1,
      "weight_kg": null,
      "reps": 12,
      "duration_seconds": 45
    }
  ]
}
```

**Último registro de um exercício** (`GET /api/exercises/wall-sit/last` → `200`)

```json
{
  "id": 40,
  "session_id": 12,
  "exercise_id": "wall-sit",
  "set_number": 1,
  "weight_kg": null,
  "reps": 12,
  "duration_seconds": 45,
  "completed_at": "2026-12-23T12:00:00.000Z",
  "week_number": 2
}
```

**Exercício com alternativas** (`GET /api/exercises/wall-sit` → `200`)

```json
{
  "id": "wall-sit",
  "name": "Wall Sit",
  "muscle_group": "pernas",
  "equipment": "nenhum",
  "default_sets": 4,
  "default_reps_or_time": "30-45s",
  "is_isometric": true,
  "is_archived": false,
  "notes": null,
  "created_at": "2026-12-23T12:00:00.000Z",
  "updated_at": "2026-12-23T12:00:00.000Z",
  "alternatives": [{ "id": "agachamento-livre", "name": "Agachamento Livre" }]
}
```

### Contrato padrão de erro

Todas as respostas de erro retornam JSON no formato:

```json
{ "error": "mensagem descritiva" }
```

| Status | Quando ocorre |
|:---:|---|
| `400` | Payload ou ID inválido, ou campo obrigatório ausente. |
| `401` | Token ausente/inválido ou credenciais inválidas no login. |
| `404` | Recurso não encontrado. |
| `409` | Conflito (ex.: `id` de exercício/rotina ou e-mail já cadastrado). |
| `429` | Limite de requisições excedido (rate limit). |
| `500` | Erro interno inesperado (middleware global). |

### Testando a API (Postman / OpenAPI)

- 🧪 **Swagger UI:** [https://isohome-api.onrender.com/docs](https://isohome-api.onrender.com/docs) — documentação interativa gerada a partir de `docs/openapi.yaml` (local: `http://localhost:3333/docs`).
- 📬 [Coleção Postman](./docs/isohome-api.postman_collection.json) — Collection v2.1 com os endpoints principais. A variável `baseUrl` já vem com `https://isohome-api.onrender.com`; troque para `http://localhost:3333` para testar localmente.
- 📘 [Especificação OpenAPI](./docs/openapi.yaml) — OpenAPI 3.0.3 com parâmetros, schemas de request/response e respostas de erro (`400`, `404`, `409`, `429`, `500`). Pode ser importada no Swagger Editor, Insomnia ou Postman.

Exemplos rápidos com `curl`:

```bash
# Health check
curl https://isohome-api.onrender.com/health

# Histórico de treinos (limit opcional)
curl "https://isohome-api.onrender.com/api/workouts?limit=10"
```

---

## 🚀 Execução local

### Pré-requisitos

- [Node.js 22](https://nodejs.org/) instalado (versão fixada em `.nvmrc`; use `nvm use`).
- [PostgreSQL](https://www.postgresql.org/) configurado.
- npm para gerenciamento de dependências.

### 1. Clone o repositório

```bash
git clone https://github.com/Dferreiraz/isohome-api.git
cd isohome-api
```

### 2. Instale as dependências

```bash
npm install
```

### 3. Configure o banco de dados

Execute o script `sql/schema.sql` no PostgreSQL para criar a estrutura necessária. Ele é idempotente e pode ser executado novamente em bancos existentes.

Para atualizar um banco já existente no Neon com a estrutura da v1.4 (usuários, autenticação, rotinas e vínculo opcional de usuário em treinos/exercícios):

```sql
-- v1.4: autenticação multiusuário e rotinas personalizadas.
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE workout_sessions
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users (id) ON DELETE SET NULL;
ALTER TABLE exercises
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS workout_sessions_user_id_idx ON workout_sessions (user_id);
CREATE INDEX IF NOT EXISTS exercises_user_id_idx ON exercises (user_id);

CREATE TABLE IF NOT EXISTS routines (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES users (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  sort_order INTEGER DEFAULT 0,
  is_archived BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS routine_exercises (
  routine_id TEXT NOT NULL REFERENCES routines (id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises (id) ON DELETE CASCADE,
  sort_order INTEGER DEFAULT 0,
  sets INTEGER,
  reps_or_time TEXT,
  PRIMARY KEY (routine_id, exercise_id)
);

CREATE INDEX IF NOT EXISTS routines_user_id_idx ON routines (user_id);
CREATE INDEX IF NOT EXISTS routine_exercises_exercise_id_idx ON routine_exercises (exercise_id);
```

Para atualizar um banco já existente no Neon com a estrutura da v1.2 (exercícios customizados e alternativas):

```sql
-- v1.2: catálogo de exercícios customizados e alternativas (substituições).
CREATE TABLE IF NOT EXISTS exercises (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  muscle_group TEXT,
  equipment TEXT,
  default_sets INTEGER,
  default_reps_or_time TEXT,
  is_isometric BOOLEAN DEFAULT FALSE,
  is_archived BOOLEAN DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS exercise_alternatives (
  exercise_id TEXT NOT NULL REFERENCES exercises (id) ON DELETE CASCADE,
  alternative_id TEXT NOT NULL REFERENCES exercises (id) ON DELETE CASCADE,
  PRIMARY KEY (exercise_id, alternative_id),
  CHECK (exercise_id <> alternative_id)
);

ALTER TABLE exercises ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS muscle_group TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS equipment TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS default_sets INTEGER;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS default_reps_or_time TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS is_isometric BOOLEAN DEFAULT FALSE;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT FALSE;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
CREATE INDEX IF NOT EXISTS exercises_is_archived_idx ON exercises (is_archived);
CREATE INDEX IF NOT EXISTS exercise_alternatives_alternative_id_idx ON exercise_alternatives (alternative_id);
```

### 4. Configure as variáveis de ambiente

Crie um arquivo `.env` com base no `.env.example`:

```env
PORT=3333
DATABASE_URL=postgresql://usuario:senha@host/database?sslmode=require

# Opcional: origens permitidas no CORS, separadas por vírgula.
# Sem a variável, o CORS aceita qualquer origem.
CORS_ORIGIN=

# Autenticação JWT: gere uma chave longa e aleatória (ex.: openssl rand -hex 32).
JWT_SECRET=
# Validade do token: segundos ou sufixos s/m/h/d (padrão: 30d).
JWT_EXPIRES_IN=30d
```

Ajuste a URL de conexão conforme as configurações do seu banco de dados. Se `DATABASE_URL` não estiver definida, a API inicia com um aviso claro e os endpoints que acessam o banco falham. Se `JWT_SECRET` não estiver definida, a API avisa no startup e as rotas de autenticação/protegidas ficam indisponíveis (as rotas anônimas continuam funcionando).

### 5. Inicie o servidor

**Desenvolvimento:**

```bash
npm run dev
```

**Produção:**

```bash
npm start
```

Após iniciar o servidor, a API estará disponível em:

- Local: `http://localhost:3333`
- Swagger UI local: `http://localhost:3333/docs`
- Produção: `https://isohome-api.onrender.com`
- Swagger UI em produção: [https://isohome-api.onrender.com/docs](https://isohome-api.onrender.com/docs)

Para verificar o funcionamento, acesse:

- Local: `http://localhost:3333/health`
- Produção: `https://isohome-api.onrender.com/health`

---

## ✅ Qualidade & Testes

- **Lint:** `npm run lint` (ESLint flat config).
- **Formatação:** `npm run format` / `npm run format:check` (Prettier).
- **Testes:** `npm test` (Node Test Runner, arquivos em `test/` — unitários + integração com stub do pool, sem banco real).
- **Cobertura:** `npm run test:coverage` (`node --test --experimental-test-coverage`).
- **CI:** `.github/workflows/ci.yml` roda lint, format check, testes e cobertura em Node 22 a cada push/PR para `main`.
- **Segurança:** `helmet` (com CSP compatível com o Swagger UI), `express-rate-limit`, CORS com allowlist opcional (`CORS_ORIGIN`), JWT HS256 opcional e senhas com `scrypt` + `timingSafeEqual`.
- **Contribuição:** veja [CONTRIBUTING.md](./CONTRIBUTING.md) para setup local e padrão de commits.

---

## 🗺️ Roadmap

- [x] Métricas por série (carga, repetições e duração) e progressão de carga.
- [x] CRUD de exercícios customizados e alternativas.
- [x] OpenAPI/Swagger em `/docs` (Swagger UI + coleção Postman).
- [x] Testes de integração das rotas com cobertura.
- [x] Autenticação JWT opcional e rotinas personalizadas por usuário.
- [ ] Migrações versionadas e seeds de exercícios.

---

## 📄 Licença

Este projeto está sob a licença **MIT**. Veja [LICENSE](./LICENSE).

Histórico de versões: [CHANGELOG.md](./CHANGELOG.md).

Copyright (c) 2026 Davi Ferreira.

---

## 👨‍💻 Autor

**Davi Ferreira**

Desenvolvedor responsável pela idealização e desenvolvimento da IsoHome API.

[![LinkedIn](https://img.shields.io/badge/LinkedIn-Davi_Ferreira-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/davirobertoferreira/)

[![Gmail](https://img.shields.io/badge/Gmail-Contato-D14836?style=for-the-badge&logo=gmail&logoColor=white)](mailto:davi2580vege@gmail.com)

---

<p align="center">
  Desenvolvido por <strong>Davi Ferreira</strong> 👋
  <br>
  <sub>IsoHome API — Gerenciamento e persistência de dados para o ecossistema IsoHome.</sub>
</p>