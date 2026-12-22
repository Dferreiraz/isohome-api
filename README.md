# 🏋️ IsoHome API

<h3 align="center">API REST para gerenciamento de treinos, sessões e histórico do aplicativo IsoHome.</h3>

<p align="center">
  <img src="https://img.shields.io/badge/STATUS-CONCLUÍDO-success?style=for-the-badge" alt="Status"/>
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

### ❤️ Healthcheck

Endpoint dedicado à verificação do funcionamento da API e da conectividade com o banco de dados PostgreSQL.

---

## 🛠 Tecnologias

### Back-End

- [Node.js](https://nodejs.org/) — Ambiente de execução JavaScript.
- [Express 5](https://expressjs.com/) — Framework para construção da API REST.

### Banco de dados

- [PostgreSQL](https://www.postgresql.org/) — Banco de dados relacional.
- [node-postgres (pg)](https://node-postgres.com/) — Cliente PostgreSQL para Node.js, com gerenciamento de conexões por Pool.

### Recursos e bibliotecas

- [CORS](https://github.com/expressjs/cors) — Controle de acesso entre diferentes origens.
- [dotenv](https://github.com/motdotla/dotenv) — Gerenciamento de variáveis de ambiente.
- [Nodemon](https://nodemon.io/) — Reinicialização automática do servidor durante o desenvolvimento.

---

## 🏗 Arquitetura

A IsoHome API utiliza uma organização em camadas para separar as responsabilidades da aplicação e facilitar a manutenção do código.

A estrutura contempla os seguintes componentes:

- **Config:** configuração e gerenciamento da conexão com o banco de dados.
- **Controllers:** processamento das requisições e gerenciamento das respostas HTTP.
- **Routes:** definição e organização dos endpoints da API.
- **SQL:** scripts responsáveis pela estruturação do banco de dados.

### Estrutura do projeto

```text
isohome-api/
├── sql/
│   └── schema.sql
├── src/
│   ├── config/
│   │   └── db.js
│   ├── controllers/
│   │   └── workoutController.js
│   ├── routes/
│   │   └── workoutRoutes.js
│   └── server.js
├── .env.example
├── .gitignore
└── package.json
```

---

## 🔗 Endpoints

A API disponibiliza endpoints para consulta e gerenciamento do estado do ciclo de treinamento e das sessões realizadas.

| Método | Endpoint | Descrição |
|:---:|---|---|
| `GET` | `/health` | Verifica o funcionamento da API e a conexão com o banco. |
| `GET` | `/api/state` | Consulta o estado atual do ciclo de treinamento. |
| `PATCH` | `/api/state/week` | Atualiza a semana atual do ciclo (1 a 12). |
| `GET` | `/api/workouts` | Consulta o histórico de sessões. |
| `GET` | `/api/workouts/:id` | Consulta uma sessão com o detalhe das séries registradas. |
| `POST` | `/api/workouts` | Registra uma nova sessão de treinamento. |
| `DELETE` | `/api/workouts/:id` | Remove uma sessão e seus registros relacionados. |
| `GET` | `/api/exercises/:exerciseId/last` | Consulta o último registro de um exercício (progressão de carga). |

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

---

## 🚀 Execução local

### Pré-requisitos

- [Node.js](https://nodejs.org/) instalado.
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

Execute o script `sql/schema.sql` no PostgreSQL para criar a estrutura necessária.

### 4. Configure as variáveis de ambiente

Crie um arquivo `.env` com base no `.env.example`:

```env
PORT=3333
DATABASE_URL=postgresql://usuario:senha@host/database?sslmode=require
```

Ajuste a URL de conexão conforme as configurações do seu banco de dados.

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

`http://localhost:3333`

Para verificar o funcionamento, acesse:

`http://localhost:3333/health`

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