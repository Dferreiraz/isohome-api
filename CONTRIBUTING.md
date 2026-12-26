# Contribuindo com a IsoHome API

Obrigado pelo interesse em contribuir! Este guia resume o fluxo local e os padrões do projeto.

## Pré-requisitos

- Node.js 22 (use `nvm use` — a versão está em `.nvmrc`)
- npm
- PostgreSQL (apenas para rodar a API localmente; os testes não dependem de banco real)

## Setup local

```bash
git clone https://github.com/Dferreiraz/isohome-api.git
cd isohome-api
nvm use
npm ci
cp .env.example .env
npm run dev
```

No Windows, use `Copy-Item .env.example .env` no lugar de `cp`. Ajuste o `DATABASE_URL` no `.env` e aplique `sql/schema.sql` no banco. A API sobe em `http://localhost:3333` e o Swagger UI fica em `http://localhost:3333/docs`.

## Scripts

| Comando                 | Descrição                                                  |
| ----------------------- | ---------------------------------------------------------- |
| `npm run dev`           | Sobe a API em modo watch (`node --watch`).                 |
| `npm start`             | Sobe a API sem watch.                                      |
| `npm run lint`          | Executa o ESLint.                                          |
| `npm run format`        | Formata os arquivos com Prettier.                          |
| `npm run format:check`  | Verifica a formatação sem alterar arquivos.                |
| `npm test`              | Roda os testes unitários e de integração (sem banco real). |
| `npm run test:coverage` | Roda os testes com relatório de cobertura (`node --test`). |

> O projeto usa ESM (`"type": "module"`), sem ponto e vírgula e com aspas simples (Prettier/ESLint).

## Antes de abrir um PR

- Rode `npm run lint`, `npm run format:check`, `npm test` e `npm run test:coverage`.
- Mantenha os contratos das rotas existentes (status codes e formato das respostas).
- Atualize `docs/openapi.yaml` (e, se necessário, a coleção Postman) ao alterar endpoints.
- Registre a mudança em `CHANGELOG.md`.
- Nunca commite `.env` ou segredos.

## Padrão de commits

Use [Conventional Commits](https://www.conventionalcommits.org/):

- `feat: ...` nova funcionalidade
- `fix: ...` correção de bug
- `refactor: ...` refatoração sem mudança de comportamento
- `test: ...` testes
- `docs: ...` documentação
- `chore: ...` manutenção, configuração e dependências

Exemplo:

```bash
git commit -m "feat: add exercise alternatives endpoint"
```
