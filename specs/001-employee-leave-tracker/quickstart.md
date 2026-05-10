# Quickstart: Employee Leave Tracker

**Date**: 2026-05-10 | **Plan**: [plan.md](./plan.md)

---

## Prerequisites

| Tool | Version | Notes |
|------|---------|-------|
| Node.js | 20 LTS | Use `nvm use` if `.nvmrc` is present |
| npm | 10+ | Bundled with Node.js 20 |
| Docker & Docker Compose | 24+ | For PostgreSQL + Redis |
| `direnv` | Any | Loads `.env.local` from vault (optional but recommended) |

---

## Repository Structure

```
/
├── backend/          # Fastify REST API
├── frontend/         # React SPA (Vite)
├── packages/
│   └── shared/       # Shared TypeScript types
├── specs/            # Feature specs and plans (this directory)
├── package.json      # npm workspaces root
└── docker-compose.yml
```

---

## First-Time Setup

### 1. Install dependencies

```bash
npm install   # installs all workspaces
```

### 2. Start infrastructure

```bash
docker compose up -d   # starts PostgreSQL 16 and Redis 7
```

### 3. Configure environment

Copy the example env file and populate values (or use `direnv` + vault CLI):

```bash
cp backend/.env.example backend/.env.local
```

Required variables in `backend/.env.local`:

```
DATABASE_URL=postgresql://leave_app:password@localhost:5432/leave_tracker
REDIS_URL=redis://localhost:6379
SESSION_SECRET=<32-byte random string>
OIDC_ISSUER_URL=https://your-sso.example.com
OIDC_CLIENT_ID=leave-tracker
OIDC_CLIENT_SECRET=<from vault>
HR_SYSTEM_BASE_URL=https://hr.example.internal/api/v1
HR_SYSTEM_API_KEY=<from vault>
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=leave-tracker@example.com
SMTP_PASS=<from vault>
AUDIT_HMAC_KEY_VAULT_PATH=leave-tracker/audit-key
```

> **Never commit `.env.local` to the repository.** It is listed in `.gitignore`.

### 4. Run database migrations

```bash
cd backend
npx prisma migrate dev
npx prisma db seed     # seeds leave types and a test fiscal year config
```

### 5. Start development servers

In separate terminals:

```bash
# Terminal 1 — API (http://localhost:3001)
cd backend && npm run dev

# Terminal 2 — SPA (http://localhost:5173)
cd frontend && npm run dev
```

The SPA proxies `/v1/` to the API in development (configured in `frontend/vite.config.ts`).

---

## Running Tests

```bash
# All tests from repo root
npm test

# Unit + integration tests (backend only)
cd backend && npm test

# E2E tests (requires both servers running)
cd frontend && npm run test:e2e

# Contract tests
cd backend && npm run test:contract
```

Coverage reports are written to `coverage/` in each workspace. CI enforces 90% line / 100% branch on domain logic.

---

## Useful Scripts

| Command | What it does |
|---------|--------------|
| `npm run build` | Builds all workspaces for production |
| `npm run lint` | Runs ESLint across all workspaces |
| `npm run typecheck` | Runs `tsc --noEmit` across all workspaces |
| `cd backend && npx prisma studio` | Opens Prisma Studio (local DB browser) |
| `cd backend && npx prisma migrate reset` | Drops and recreates the local database |

---

## OpenAPI / API Docs

The API serves Swagger UI in development at:

```
http://localhost:3001/docs
```

The OpenAPI 3.1 schema is also available at:

```
http://localhost:3001/docs/json
```

The spec file at `specs/001-employee-leave-tracker/contracts/leave-api.openapi.yaml` is the source of truth; the Fastify Swagger plugin validates runtime responses against it.

---

## Audit Log

Audit events are written to the `audit` schema in PostgreSQL. To inspect them locally:

```sql
SELECT * FROM audit.audit_events ORDER BY occurred_at DESC LIMIT 20;
```

The `audit` schema is read-only to the application user (`leave_app`). A separate `audit_reader` role is used for inspection queries.

---

## Common Development Tasks

### Add a database migration

```bash
cd backend
npx prisma migrate dev --name <migration-name>
```

### Regenerate shared types from OpenAPI schema

```bash
cd packages/shared
npm run generate   # runs openapi-typescript against leave-api.openapi.yaml
```

### Reset the notification queue

```bash
# Connect to Redis and flush the BullMQ queues (dev only)
docker exec -it <redis-container> redis-cli FLUSHDB
```
