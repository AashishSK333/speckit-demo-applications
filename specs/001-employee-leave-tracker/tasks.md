# Tasks: Employee Leave Tracker

**Input**: Design documents from `/specs/001-employee-leave-tracker/`
**Prerequisites**: plan.md ✅ | spec.md ✅ | research.md ✅ | data-model.md ✅ | contracts/ ✅ | quickstart.md ✅

**Tech Stack**: TypeScript 5.x monorepo · Fastify 4 · React 18 · Prisma ORM · PostgreSQL 16 · Redis 7 · BullMQ · openid-client (OIDC)

**Test Strategy**: Constitution Principle IV mandates TDD for domain logic. Unit tests for overlap detection, balance enforcement, and RBAC are written **before** their implementations. Contract tests use msw stubs against the OpenAPI 3.1 schemas.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no blocking dependency)
- **[Story]**: User story this task belongs to (US1–US5 map to P1–P5 in spec.md)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Monorepo scaffolding, tooling, and Docker services. No business logic.

- [x] T001 Create npm workspaces monorepo root with `package.json`, `.nvmrc` (Node 20), `.gitignore`, `turbo.json` (or `npm run -w` scripts)
- [x] T002 Scaffold `backend/` workspace: `tsconfig.json`, Fastify 4, Prisma CLI, Vitest, Supertest, `package.json`
- [x] T003 [P] Scaffold `frontend/` workspace: Vite 5, React 18, TypeScript, TanStack Query 5, React Router 6, `package.json`
- [x] T004 [P] Scaffold `packages/shared/` workspace: TypeScript types package, `package.json`, `tsconfig.json`
- [x] T005 [P] Configure ESLint (typescript-eslint) + Prettier across all workspaces in root `eslint.config.js` and `.prettierrc`
- [x] T006 [P] Configure TypeScript project references across workspaces in root `tsconfig.base.json`
- [x] T007 Create `docker-compose.yml` with PostgreSQL 16 and Redis 7 services, health checks, and named volumes
- [x] T008 [P] Create `backend/.env.example` documenting all required environment variables (DATABASE_URL, REDIS_URL, OIDC_*, HR_SYSTEM_*, SMTP_*, SESSION_SECRET, AUDIT_HMAC_KEY_VAULT_PATH)
- [x] T089 Create `.github/workflows/ci.yml` running on every PR: lint (`npm run lint`), typecheck (`npm run typecheck`), unit + contract tests (`npm test`), `npm audit --audit-level=high`; fail the build on any step error *(fixes M2 — CI gate required before T084 SCA step has a pipeline to run in)*

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure all user stories depend on. Must be fully complete before any story phase begins.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [x] T009 Create Prisma schema for `User`, `LeaveType`, `FiscalYearConfig` entities in `backend/src/infra/db/schema.prisma` and run initial migration `001_users_and_config`
- [x] T010 Create Prisma seed script `backend/src/infra/db/seed.ts` seeding four `LeaveType` rows (VACATION/15, SICK_LEAVE/10, PERSONAL_DAY/3, BEREAVEMENT/5) and default `FiscalYearConfig` (Jan 1)
- [x] T011 [P] Configure Fastify server entry point `backend/src/server.ts` with `@fastify/cors`, `@fastify/helmet`, `@fastify/sensible`, `@fastify/swagger` (OpenAPI 3.1), and `@fastify/swagger-ui` plugins
- [x] T012 [P] Configure structured JSON logging (Pino) with mandatory fields `trace_id`, `correlation_id`, `service`, `level`, `timestamp` (ISO 8601 UTC), `user_id` (hashed) in `backend/src/config/logger.ts`
- [x] T013 [P] Implement config loader `backend/src/config/index.ts` reading from environment variables with AWS Secrets Manager adapter stub (falls back to `process.env` in non-production)
- [x] T014 Implement OIDC authentication plugin `backend/src/api/v1/auth/oidc.plugin.ts` using `openid-client` with PKCE, `@fastify/session` backed by Redis, `HttpOnly`+`Secure`+`SameSite=Strict` cookie
- [x] T015 [P] Implement auth routes `backend/src/api/v1/auth/index.ts`: `GET /v1/auth/login` (redirect to SSO), `GET /v1/auth/callback` (exchange code), `POST /v1/auth/logout` (clear session)
- [x] T016 Implement HR system polling adapter `backend/src/infra/hr-system/hr-client.ts` with opossum circuit breaker, Redis cache (TTL 24h), delta sync via `updatedSince`, and manager-change reconciliation
- [x] T017 [P] Implement user sync service `backend/src/infra/hr-system/user-sync.service.ts`: reconcile HR API employee list with local `User` table on login and on 15-min poll interval
- [x] T018 [P] Configure BullMQ queue infrastructure `backend/src/infra/queue/queue.ts` and notification worker skeleton `backend/src/infra/queue/notification.worker.ts` with exponential backoff (max 5 retries)
- [x] T019 Implement `AuditService` `backend/src/domain/audit/audit.service.ts` writing append-only events to the `audit` PostgreSQL schema with per-user HMAC pseudonymisation (vault key lookup via config)
- [x] T020 [P] Create `audit` PostgreSQL schema, `audit_events` table migration `002_audit_schema`, and revoke UPDATE/DELETE from the app role in `backend/src/infra/db/migrations/`
- [x] T021 [P] Configure Vitest + Supertest test infrastructure: `backend/vitest.config.ts`, test helpers, database transaction rollback fixture for unit/integration tests; set `coverage.thresholds` to `lines: 90, branches: 100` scoped to `src/domain/**` (Constitution Principle IV gate — fixes C2)
- [x] T022 [P] Configure msw contract test infrastructure `backend/tests/contract/setup.ts` with the HR system stub handlers derived from `contracts/hr-system.openapi.yaml`
- [x] T023 [P] Configure Playwright E2E infrastructure: `frontend/playwright.config.ts`, global setup/teardown, test user seed helper
- [x] T024 [P] Export shared TypeScript entity types from `packages/shared/src/types/index.ts`: `LeaveRequest`, `LeaveBalance`, `LeaveType`, `LeaveStatus`, `AuditEvent`, `EmployeeSummary`
- [x] T088 [P] Set up OpenTelemetry distributed tracing: install `@opentelemetry/sdk-node`, `@opentelemetry/auto-instrumentations-node`; configure OTLP exporter in `backend/src/config/tracing.ts`; propagate `trace_id` through Fastify request lifecycle, HR system client (`hr-client.ts`), and BullMQ worker — ensuring full request path is covered (Constitution Principle VIII MUST — fixes C1)

**Checkpoint**: Foundation ready — all user story phases can now begin.

---

## Phase 3: User Story 1 — Employee Submits a Leave Request (Priority: P1) 🎯 MVP

**Goal**: An employee can log in via SSO, select leave type and date range, submit a request, and receive confirmation. The manager is notified by email.

**Independent Test**: Log in as employee → submit a 3-day Vacation request for a future date with no conflicts → verify request appears in history with PENDING status and the manager's inbox contains the notification email.

### Tests (TDD — write first, verify they fail before T029)

- [x] T025 [P] [US1] Unit tests for `OverlapValidator`: no-overlap pass, exact-boundary overlap, partial overlap, single-day request, zero-balance rejection — in `backend/tests/unit/overlap.validator.test.ts`
- [x] T026 [P] [US1] Unit tests for `LeaveBalanceService`: correct remaining balance computation, pending deduction, approved deduction, zero-balance case — in `backend/tests/unit/leave-balance.service.test.ts`
- [x] T027 [P] [US1] Contract test for `POST /v1/leave-requests` against `contracts/leave-api.openapi.yaml` schema in `backend/tests/contract/leave-requests.contract.test.ts`

### Implementation

- [x] T028 [US1] Add `LeaveRequest` and `LeaveBalance` entities to Prisma schema and run migration `003_leave_requests_and_balances` in `backend/src/infra/db/schema.prisma`
- [x] T029 [US1] Implement `OverlapValidator` in `backend/src/domain/leave/overlap.validator.ts` using PostgreSQL date-range overlap query (`start <= other_end AND other_start <= end` WHERE `status IN ('PENDING','APPROVED')`)
- [x] T030 [US1] Implement `LeaveBalanceService.getBalances()` and `computeRemaining()` in `backend/src/domain/leave/leave-balance.service.ts` (dynamic computation, no stored counter)
- [x] T031 [US1] Implement `LeaveRequestService.submit()` in `backend/src/domain/leave/leave-request.service.ts`: validate balance, validate no overlap, create request in PENDING status, write `AuditEvent` in same transaction, enqueue manager notification
- [x] T032 [US1] Implement `POST /v1/leave-requests` route handler in `backend/src/api/v1/leave-requests/index.ts` with OpenAPI schema validation and typed error responses (400 overlap/balance, 422 business rule)
- [x] T033 [P] [US1] Implement `GET /v1/leave-types` route in `backend/src/api/v1/leave-types/index.ts` returning seeded leave types (no auth required per contract)
- [x] T034 [US1] Implement `NotificationService.enqueueManagerNotification()` in `backend/src/domain/notification/notification.service.ts` with idempotency key `{requestId}:submitted`
- [x] T035 [US1] Implement notification worker email dispatch for `notify-manager-new-request` event in `backend/src/infra/queue/notification.worker.ts` using Nodemailer SMTP adapter
- [x] T036 [P] [US1] Create email template `backend/src/infra/email/templates/notify-manager-new-request.html` (employee name, leave type, date range, link to pending requests)
- [x] T037 [P] [US1] Frontend: `LeaveRequestForm` component (leave type selector, date range picker, optional reason textarea, submit button) in `frontend/src/components/leave/LeaveRequestForm.tsx`
- [x] T038 [P] [US1] Frontend: API service function `submitLeaveRequest()` in `frontend/src/services/leaveRequests.ts` calling `POST /v1/leave-requests`
- [x] T039 [US1] Frontend: Employee `Dashboard` page rendering `LeaveRequestForm` in `frontend/src/pages/employee/Dashboard.tsx`

**Checkpoint**: US1 fully functional — employee can submit a leave request and manager receives email notification.

---

## Phase 4: User Story 2 — Manager Reviews and Actions Pending Requests (Priority: P2)

**Goal**: A manager sees all PENDING requests from direct reports and can approve or reject each with a mandatory comment. The employee is notified by email.

**Independent Test**: As manager, view pending requests list after a direct report submits → approve one with a comment → verify request status changes to APPROVED, employee receives notification, balance is deducted; reject another → verify REJECTED status, balance unchanged.

### Tests (TDD — write first, verify they fail before T043)

- [x] T040 [P] [US2] Unit tests for RBAC direct-report guard: own direct report passes, non-direct-report throws Forbidden, manager-is-also-employee case — in `backend/tests/unit/rbac.guard.test.ts`
- [x] T041 [P] [US2] Unit tests for `LeaveRequestService.approve()` and `reject()`: comment required guard, balance deduction on approve, balance unchanged on reject, audit event written — in `backend/tests/unit/leave-request.service.test.ts`
- [x] T042 [P] [US2] Contract tests for `POST /v1/managers/me/pending-requests/:id/approve` and `reject` in `backend/tests/contract/managers.contract.test.ts`

### Implementation

- [x] T043 [US2] Implement RBAC direct-report guard `backend/src/domain/leave/rbac.guard.ts`: verify `actionedById` is the `manager_id` of the requesting employee (using cached HR relationships)
- [x] T044 [US2] Implement `LeaveRequestService.approve()` and `reject()` in `backend/src/domain/leave/leave-request.service.ts`: require non-empty comment, transition status, write `AuditEvent`, enqueue employee notification — all in one transaction
- [x] T045 [US2] Implement `GET /v1/managers/me/pending-requests` route with cursor-based pagination in `backend/src/api/v1/managers/index.ts`
- [x] T046 [US2] Implement `POST /v1/managers/me/pending-requests/:id/approve` route in `backend/src/api/v1/managers/index.ts`
- [x] T047 [US2] Implement `POST /v1/managers/me/pending-requests/:id/reject` route in `backend/src/api/v1/managers/index.ts`
- [x] T048 [US2] Implement `NotificationService.enqueueEmployeeDecisionNotification()` for approved and rejected events in `backend/src/domain/notification/notification.service.ts`
- [x] T049 [P] [US2] Create email templates `notify-employee-approved.html` and `notify-employee-rejected.html` in `backend/src/infra/email/templates/` (status, date range, manager comment)
- [x] T050 [P] [US2] Frontend: `PendingRequests` page listing direct-report requests with employee name, leave type, date range, duration, reason in `frontend/src/pages/manager/PendingRequests.tsx`
- [x] T051 [P] [US2] Frontend: `ActionRequestModal` component with comment textarea and Approve / Reject buttons in `frontend/src/components/leave/ActionRequestModal.tsx`
- [x] T052 [P] [US2] Frontend: `usePendingRequests` hook with TanStack Query in `frontend/src/hooks/usePendingRequests.ts`

**Checkpoint**: US1 + US2 functional — full approval lifecycle operational end-to-end.

---

## Phase 5: User Story 3 — Employee Views Leave Balance and History (Priority: P3)

**Goal**: An employee's dashboard shows current remaining balance per leave type for the fiscal year and a reverse-chronological history of all requests with status and manager comments.

**Independent Test**: Log in as employee with at least one approved and one pending request → verify balance dashboard shows correct remaining days for each leave type → verify history shows all requests in reverse-chronological order with correct statuses and comments.

### Tests (TDD — write first, verify they fail before T056)

- [x] T053 [P] [US3] Contract test for `GET /v1/leave-balances` in `backend/tests/contract/leave-balances.contract.test.ts`
- [x] T054 [P] [US3] Contract test for `GET /v1/leave-requests` (employee history, cursor pagination) in `backend/tests/contract/leave-requests.contract.test.ts`

### Implementation

- [x] T055 [US3] Implement `GET /v1/leave-balances` route returning computed balances for all four leave types for the current (or specified) fiscal year in `backend/src/api/v1/leave-balances/index.ts`
- [x] T056 [US3] Implement `GET /v1/leave-requests` route (employee history) with cursor-based pagination and optional `status` filter in `backend/src/api/v1/leave-requests/index.ts`
- [x] T057 [US3] Implement `GET /v1/leave-requests/:id` route with employee-or-direct-manager access check in `backend/src/api/v1/leave-requests/index.ts`
- [x] T058 [P] [US3] Frontend: `BalanceDashboard` section with per-leave-type balance cards (total / used / pending / remaining) in `frontend/src/components/leave/BalanceDashboard.tsx`
- [x] T059 [P] [US3] Frontend: `LeaveHistoryTable` component (reverse-chronological, with status chip and manager comment column) in `frontend/src/components/leave/LeaveHistoryTable.tsx`
- [x] T060 [P] [US3] Frontend: `useLeaveBalance` hook in `frontend/src/hooks/useLeaveBalance.ts`
- [x] T061 [P] [US3] Frontend: `useLeaveHistory` hook with cursor pagination in `frontend/src/hooks/useLeaveHistory.ts`
- [x] T062 [US3] Frontend: Wire `BalanceDashboard` and `LeaveHistoryTable` into Employee `Dashboard` page in `frontend/src/pages/employee/Dashboard.tsx`

**Checkpoint**: US3 functional — employee dashboard shows live balances and full request history.

---

## Phase 6: User Story 4 — Manager Views Team Calendar (Priority: P4)

**Goal**: A manager views a month calendar showing approved absences of their direct reports by date, with employee name and leave type. Calendar supports month navigation.

**Independent Test**: After at least one direct report has an approved leave request, navigate to the team calendar for that month → verify the employee's name and leave type appear on the correct dates → navigate to adjacent months → verify calendar updates.

### Tests (TDD — write first, verify they fail before T066)

- [x] T063 [P] [US4] Contract test for `GET /v1/managers/me/team-calendar` in `backend/tests/contract/managers.contract.test.ts`

### Implementation

- [x] T064 [US4] Implement `GET /v1/managers/me/team-calendar` route (year + month query params) returning approved absences for direct reports in `backend/src/api/v1/managers/index.ts`
- [x] T065 [P] [US4] Frontend: `TeamCalendar` component with month-grid layout, absence chips per day (employee name + leave type), and Previous / Next month navigation in `frontend/src/components/calendar/TeamCalendar.tsx`
- [x] T066 [P] [US4] Frontend: `useTeamCalendar` hook with TanStack Query in `frontend/src/hooks/useTeamCalendar.ts`
- [x] T067 [US4] Frontend: Manager `TeamCalendar` page in `frontend/src/pages/manager/TeamCalendar.tsx`

**Checkpoint**: US4 functional — manager has full team visibility for capacity planning.

---

## Phase 7: User Story 5 — Employee Cancels a Pending Request (Priority: P5)

**Goal**: An employee can cancel a PENDING leave request. The status changes to CANCELLED, the pending balance deduction is reversed, and the manager is notified.

**Independent Test**: Submit a leave request as employee → cancel it before manager actions it → verify status is CANCELLED, balance is restored to pre-submission value, and manager receives cancellation notification.

### Tests (TDD — write first, verify they fail before T072)

- [x] T068 [P] [US5] Unit tests for `LeaveRequestService.cancel()`: PENDING → CANCELLED passes, APPROVED → CANCELLED throws, REJECTED → CANCELLED throws; audit event written — in `backend/tests/unit/leave-request.service.test.ts`
- [x] T069 [P] [US5] Contract test for `POST /v1/leave-requests/:id/cancel` in `backend/tests/contract/leave-requests.contract.test.ts`

### Implementation

- [x] T070 [US5] Implement `LeaveRequestService.cancel()` in `backend/src/domain/leave/leave-request.service.ts`: guard status = PENDING, transition to CANCELLED, write `AuditEvent`, enqueue manager notification — all in one transaction
- [x] T071 [US5] Implement `POST /v1/leave-requests/:id/cancel` route with owner-only access check in `backend/src/api/v1/leave-requests/index.ts`
- [x] T072 [US5] Implement `NotificationService.enqueueManagerCancellationNotification()` in `backend/src/domain/notification/notification.service.ts` with idempotency key `{requestId}:cancelled`
- [x] T073 [P] [US5] Create email template `notify-manager-cancelled.html` in `backend/src/infra/email/templates/` (employee name, leave type, original date range)
- [x] T074 [P] [US5] Frontend: Cancel button (visible only on PENDING requests) in `LeaveHistoryTable` component in `frontend/src/components/leave/LeaveHistoryTable.tsx`

**Checkpoint**: All five user stories functional and independently testable.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Security hardening, observability, edge cases, and E2E validation.

- [x] T075 [P] Observability: instrument Fastify metrics plugin (Prometheus-compatible) for leave request success rate, API latency p50/p95/p99, notification delivery rate in `backend/src/api/plugins/metrics.plugin.ts`
- [x] T076 [P] Observability: define alerting thresholds and write `docs/runbook.md` (on-call procedures, circuit breaker states, queue depth alerts, HR system outage procedure)
- [x] T077 GDPR: per-user HMAC key provisioning at first login in `backend/src/domain/audit/audit.service.ts` (write key to vault on new user creation; handle erased user case with `actor_token: "ERASED"`)
- [x] T090 [P] Unit tests for fiscal year boundary validation: request spanning boundary is rejected, request within same fiscal year passes, single-day request on last day of fiscal year passes — in `backend/tests/unit/leave-request.service.test.ts` *(TDD gate — write and verify FAIL before T078; fixes M4)*
- [x] T078 [P] Edge case: fiscal year boundary request validation in `LeaveRequestService.submit()` — reject requests spanning fiscal year boundary with guidance message in `backend/src/domain/leave/leave-request.service.ts` *(depends on T090 failing first)*
- [x] T079 [P] Edge case: HR system unavailability banner — frontend displays a warning when user's HR sync timestamp is stale (> 30 min) in `frontend/src/components/shared/HrSyncWarning.tsx`
- [x] T080 [P] Edge case: manager-is-also-employee routing — verify manager's own leave requests route to their own manager (covered by `manager_id` chain in `User` model; add explicit integration test in `backend/tests/integration/manager-employee.test.ts`)
- [x] T081 [P] Security: CSRF protection on all mutation endpoints via `@fastify/csrf-protection` plugin in `backend/src/api/plugins/csrf.plugin.ts`
- [x] T082 [P] Security: rate limiting via `@fastify/rate-limit` plugin per authenticated user in `backend/src/api/plugins/rate-limit.plugin.ts`
- [x] T083 [P] Security: input sanitisation middleware (strip HTML from `reason` and `manager_comment` fields) in `backend/src/api/plugins/sanitise.plugin.ts`
- [x] T084 [P] SCA: add `npm audit --audit-level=high` step to CI configuration in `.github/workflows/ci.yml`; add `audit` script to root `package.json`
- [x] T085 [P] Playwright E2E: US1 golden path — submit leave request, verify PENDING status and manager notification — in `frontend/tests/e2e/submit-request.spec.ts`
- [x] T086 [P] Playwright E2E: US2 manager approval flow — approve with comment, verify APPROVED status and employee notification — in `frontend/tests/e2e/manager-approval.spec.ts`
- [x] T087 Run `quickstart.md` validation end-to-end on a clean environment (fresh Docker Compose, migrate, seed, start both servers, execute all acceptance scenarios from spec.md)
- [x] T091 [P] Performance benchmark: run `autocannon` (or `k6`) against `GET /v1/leave-balances` and `GET /v1/managers/me/team-calendar` with a seeded dataset of 50 direct reports; assert p95 latency < 3 000 ms; add script in `backend/tests/perf/` and wire into CI as an optional step *(fixes H1 — SC-003 and SC-004 verification)*
- [x] T092 Configure PostgreSQL range partitioning by year on `audit.audit_events` (`occurred_at`) in `backend/src/infra/db/migrations/003_audit_partitions`; document 7-year retention schedule and archival procedure in `docs/runbook.md` *(fixes H2 — SC-008 7-year retention)*
- [x] T093 [P] Write access-control integration test suite in `backend/tests/integration/access-control.test.ts` covering: employee A cannot read or mutate employee B's leave requests or balances; manager cannot read or action requests from non-direct-reports; all API endpoints tested with mismatched session tokens *(fixes H3 — SC-009 zero cross-team data leaks)*
- [x] T094 Add inactive-employee guard to `LeaveRequestService.submit()` in `backend/src/domain/leave/leave-request.service.ts`: if `employee.is_active = false` throw a clear error; add integration test `backend/tests/integration/inactive-employee.test.ts` covering: deleted employee cannot submit, existing requests remain visible to previous manager *(fixes M3 — spec edge case)*

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies — start immediately
- **Phase 2 (Foundational)**: Depends on Phase 1 completion — **BLOCKS all user story phases**
- **Phase 3–7 (User Stories)**: All depend on Phase 2; can proceed in priority order or in parallel with separate developers
- **Phase 8 (Polish)**: Depends on all desired user story phases being complete

### User Story Dependencies

| Story | Depends On | Notes |
|-------|------------|-------|
| US1 (P1) — Submit Request | Phase 2 complete | No story dependencies; MVP deliverable |
| US2 (P2) — Manager Actions | Phase 2 + US1 functional | Requires LeaveRequest entity and submit flow |
| US3 (P3) — Balance & History | Phase 2 + US1 entities | GET routes; no dependency on US2 |
| US4 (P4) — Team Calendar | Phase 2 + US1 entities | Uses approved requests from US2; needs US2 data to be meaningful |
| US5 (P5) — Cancel Request | Phase 2 + US1 functional | Requires PENDING requests to exist |

### Within Each User Story

1. Write tests first (TDD gate — Constitution Principle IV)
2. Verify tests **fail** before writing implementation
3. Domain models and services before route handlers
4. Backend route before frontend service/hook
5. Service/hook before page component

---

## Parallel Examples

### Phase 2 — Run together after T009 completes

```
T011 (Fastify server)       T012 (Pino logging)         T013 (Config loader)
T015 (Auth routes)          T018 (BullMQ queue)         T020 (Audit schema migration)
T021 (Vitest setup)         T022 (msw setup)            T023 (Playwright setup)
T024 (Shared types)
```

### Phase 3 (US1) — Run together

```
T025 (OverlapValidator tests)    T026 (BalanceService tests)    T027 (Contract test POST)
```
Then, after tests are confirmed failing:
```
T033 (GET /leave-types)    T036 (Email template)    T037 (LeaveRequestForm)    T038 (API service)
```

### Phase 4 (US2) — Run together

```
T040 (RBAC unit tests)    T041 (approve/reject unit tests)    T042 (contract tests)
```
Then:
```
T049 (Email templates)    T050 (PendingRequests page)    T051 (ActionRequestModal)    T052 (usePendingRequests hook)
```

---

## Implementation Strategy

### MVP First (US1 Only)

1. Complete Phase 1 (Setup)
2. Complete Phase 2 (Foundational) — **CRITICAL: blocks everything**
3. Complete Phase 3 (US1 — Submit Request)
4. **STOP and VALIDATE**: submit a request end-to-end, confirm manager notification arrives
5. Demo or deploy MVP

### Incremental Delivery

| Milestone | Phases | Deliverable |
|-----------|--------|-------------|
| MVP | 1 + 2 + 3 | Employee can submit leave + manager is notified |
| M2 | + 4 | Manager can approve / reject; employee notified |
| M3 | + 5 | Employee can see balance and history dashboard |
| M4 | + 6 | Manager has team calendar view |
| M5 | + 7 | Employee can cancel pending request |
| Release | + 8 | Production-hardened with observability + security |

### Parallel Team Strategy (3 developers after Phase 2)

- **Dev A**: US1 (Phase 3) → US5 (Phase 7)
- **Dev B**: US2 (Phase 4) → US4 (Phase 6)
- **Dev C**: US3 (Phase 5) → Phase 8 (Polish)

---

## Notes

- `[P]` tasks touch different files and have no dependency on concurrent tasks in the same phase
- TDD tasks (T025–T027, T040–T042, T053–T054, T063, T068–T069, T090) **must fail** before implementation begins — Constitution Principle IV
- Every state transition task (T031, T044, T070) writes an `AuditEvent` in the same PostgreSQL transaction — never as a separate step
- Commit after each task or logical group before moving forward
- Stop at each phase checkpoint to validate independently before proceeding
