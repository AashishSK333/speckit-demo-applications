# Implementation Plan: Employee Leave Tracker

**Branch**: `001-employee-leave-tracker` | **Date**: 2026-05-10 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/001-employee-leave-tracker/spec.md`

## Summary

A web application enabling employees to submit, view, and cancel leave requests, and managers to approve or reject their direct reports' requests with a team calendar view. Built as a TypeScript monorepo (Fastify REST API + React SPA) backed by PostgreSQL, with OAuth 2.0 / OIDC SSO, an immutable audit log, email notifications via BullMQ job queue, and circuit-breaker-protected HR system integration.

## Technical Context

**Language/Version**: TypeScript 5.x; Node.js 20 LTS (backend); React 18 (frontend)
**Primary Dependencies**: Fastify 4, Prisma ORM, React 18, TanStack Query 5, date-fns, BullMQ, Passport.js (openid-client), opossum (circuit breaker)
**Storage**: PostgreSQL 16 (primary operational data + audit log in isolated schema), Redis 7 (BullMQ job queue, session cache)
**Testing**: Vitest (unit + integration), Supertest (API), Playwright (E2E), msw (service contract mocks)
**Target Platform**: Linux server (containerised via Docker Compose / Kubernetes), modern browsers (Chrome 120+, Firefox 120+, Safari 17+)
**Project Type**: Web application (REST API + React SPA, npm workspaces monorepo)
**Performance Goals**: Dashboard load < 3 s (SC-003); team calendar for 50 direct reports < 3 s (SC-004); notifications delivered < 60 s of state change (SC-006)
**Constraints**: TLS 1.3+; access tokens ≤ 15 min; audit log 7-year retention; zero cross-team data exposure; GDPR/CCPA data minimisation; cyclomatic complexity ≤ 10 per function
**Scale/Scope**: Organisation-scale v1; 1,000–10,000 employees; single-tenant

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.*

| # | Principle | Status | Notes |
|---|-----------|--------|-------|
| I | Single Responsibility | ✅ PASS | Business logic (overlap detection, balance calculation) isolated in `domain/` service layer; bounded contexts: LeaveRequest, LeaveBalance, Notification, AuditLog, Auth — each owns its persistence and rules |
| II | KISS | ✅ PASS | Monorepo with two deployable apps (API + SPA) justified for v1 single team; no microservices; YAGNI on multi-tenancy; monolith-first, split only if scale demands |
| III | SOLID | ✅ PASS | Repository pattern enforces DI at persistence boundary; strategy pattern for notification channel (email v1, extensible for Slack/push); subtypes of LeaveStatus are non-substituted enums, not polymorphism |
| IV | TDD | ⚠️ GATE | Tests MUST precede implementation for: FR-002 (overlap detection), FR-003 (balance enforcement), FR-009/010 (manager comment required), FR-019/021 (RBAC). Coverage gates: 90% line minimum; 100% branch for balance and RBAC paths |
| V | Contract Testing | ⚠️ GATE | Consumer-driven contract tests required for: SSO/OIDC provider (token introspection), HR system API (employee/manager endpoint), email notification service (delivery webhook) |
| VI | Security by Design | ⚠️ GATE | OAuth 2.0 / OIDC ≤ 15 min tokens (FR-017 ✅); AES-256 at rest (PostgreSQL TDE or filesystem encryption); TLS 1.3+ on all endpoints; secrets in vault — provider TBD (see research.md); STRIDE threat model required; OWASP Top 10 verified per PR |
| VII | Compliance | ⚠️ GATE | GDPR/CCPA: leave reason is personal data → data minimisation enforced; right-to-erasure vs. 7-year audit retention conflict resolved via user ID pseudonymisation in audit events (see research.md §GDPR-001) |
| VIII | Observability | ⚠️ GATE | Structured JSON logging: trace_id, correlation_id, service, level, timestamp (ISO 8601 UTC), user_id (hashed); metrics: leave request success rate, API p50/p95/p99, notification delivery rate; alerting thresholds defined in runbook before first production deploy |
| IX | Audit Trail | ✅ PASS | FR-020 + SC-008: immutable audit log for every LeaveRequest state transition; 7-year retention; stored in isolated `audit` PostgreSQL schema with REVOKE UPDATE/DELETE; append-only application role |
| X | Fault Tolerance | ⚠️ GATE | Circuit breakers (opossum) on HR system API and email service; BullMQ exponential backoff (max 5 retries) for notification jobs; idempotency keys on notification dispatch; HR system fallback: last-known relationship with visible warning (edge case from spec) |
| XI | API Design Standards | ⚠️ GATE | OpenAPI 3.1 schema-first via Fastify Swagger plugin; URI versioning `/v1/`; cursor-based pagination on all list endpoints; leave duration as integer calendar days (not float) |
| XII | DRY | ✅ PASS | `packages/shared` TypeScript package for entity types and enums shared by API and SPA; business rules live once in `backend/src/domain/`; no copy-paste of validation logic |

**Gate failures**: None that block research. Gates IV, V, VI, VII, VIII, X, XI require design decisions resolved in research.md before implementation begins.

## Project Structure

### Documentation (this feature)

```text
specs/001-employee-leave-tracker/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/
│   ├── leave-api.openapi.yaml     # REST API contract (published by this service)
│   └── hr-system.openapi.yaml     # HR system API contract (consumed by this service)
└── tasks.md             # Phase 2 output — NOT created by /speckit.plan
```

### Source Code (repository root)

```text
backend/
├── src/
│   ├── api/
│   │   └── v1/
│   │       ├── leave-requests/    # POST, GET, PATCH routes
│   │       ├── leave-balances/    # GET routes
│   │       ├── managers/          # GET pending, GET calendar routes
│   │       └── auth/              # OIDC callback, token refresh
│   ├── domain/
│   │   ├── leave/
│   │   │   ├── leave-request.service.ts
│   │   │   ├── leave-balance.service.ts
│   │   │   └── overlap.validator.ts
│   │   ├── notification/
│   │   │   └── notification.service.ts
│   │   └── audit/
│   │       └── audit.service.ts
│   ├── infra/
│   │   ├── db/                    # Prisma schema + migrations
│   │   ├── hr-system/             # HR API client (circuit-breaker wrapped)
│   │   ├── email/                 # Email provider adapter (Nodemailer / SES)
│   │   └── queue/                 # BullMQ workers + job definitions
│   └── config/                    # Config loader (reads from vault / env)
├── tests/
│   ├── unit/
│   ├── integration/
│   └── contract/

frontend/
├── src/
│   ├── components/
│   │   ├── leave/                 # LeaveRequestForm, LeaveHistoryTable
│   │   ├── calendar/              # TeamCalendar
│   │   └── shared/                # BalanceBadge, StatusChip, etc.
│   ├── pages/
│   │   ├── employee/              # Dashboard, LeaveRequest
│   │   └── manager/               # PendingRequests, TeamCalendar
│   ├── services/                  # API client (typed, generated from OpenAPI)
│   └── hooks/                     # useLeaveBalance, usePendingRequests, etc.
└── tests/
    ├── unit/
    └── e2e/                       # Playwright scenarios

packages/
└── shared/
    └── src/
        └── types/                 # LeaveRequest, LeaveType, LeaveStatus, AuditEvent enums/interfaces
```

**Structure Decision**: Web application layout (backend + frontend + shared package) managed by npm workspaces. Backend and frontend are independently deployable; domain logic lives exclusively in `backend/src/domain/` and is never imported by the frontend; the SPA communicates only via the REST API contract.

## Complexity Tracking

> No violations requiring justification at pre-design stage.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |
