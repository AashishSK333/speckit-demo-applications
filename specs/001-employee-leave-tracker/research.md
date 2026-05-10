# Research: Employee Leave Tracker

**Phase**: 0 (Pre-design) | **Date**: 2026-05-10 | **Plan**: [plan.md](./plan.md)

All `NEEDS CLARIFICATION` items from Technical Context and Constitution Check gates resolved below.

---

## TECH-001: Tech Stack Selection

**Decision**: TypeScript 5.x monorepo — Fastify 4 (API) + React 18 SPA + Prisma ORM + PostgreSQL 16

**Rationale**:
- TypeScript provides compile-time type safety across the full stack; shared types between API and SPA reduce contract drift without a gRPC/GraphQL layer.
- Fastify 4 has first-class TypeScript support, a mature OpenAPI/Swagger plugin (`@fastify/swagger`), and measurably lower overhead than Express for the target load profile.
- Prisma ORM generates TypeScript types from the database schema, enforcing a single source of truth (Constitution Principle XII).
- PostgreSQL 16 ACID transactions are required for balance-update + audit-write atomicity (Constitution Principle IX). It also supports row-level security for future multi-tenant extension.
- React 18 + TanStack Query 5 is the most battle-tested combination for data-heavy dashboards with background refetching (needed for balance and pending-request views).

**Alternatives considered**:
- Next.js: Rejected — SSR is unnecessary for an authenticated intranet app; the SPA/API split is cleaner for separate deploy cadences and CORS control.
- NestJS: Rejected — opinionated DI container adds overhead without benefit at v1 scale; Fastify plugins achieve the same composition.
- GraphQL: Rejected — over-engineered for five well-scoped REST resources; adds resolver complexity incompatible with OpenAPI-first requirement (Constitution Principle XI).

---

## TECH-002: Secrets Management (Vault Provider)

**Decision**: AWS Secrets Manager as primary vault; HashiCorp Vault as self-hosted alternative (configuration-driven via `config/vault.ts` adapter)

**Rationale**:
- The spec assumes cloud deployment; AWS Secrets Manager is the lowest-friction option with automatic rotation support and IAM-based access control.
- The config adapter pattern (Constitution Principle III — Open/Closed) allows switching to HashiCorp Vault for on-premises deployments without changing application code.
- No secrets in `.env` files committed to the repository; local development uses `direnv` + a `.env.local` file listed in `.gitignore`, populated from the vault CLI.

**Secrets requiring rotation cadence** (Constitution §Secrets Rotation):
| Secret | Rotation |
|--------|----------|
| PostgreSQL credentials | 180 days |
| Redis auth token | 180 days |
| JWT signing key | 365 days (with 30-day overlap) |
| Email provider API key | 90 days |
| HR system API key | 90 days |
| TLS certificates | Automated via ACM / Let's Encrypt |

---

## TECH-003: SSO / OIDC Integration

**Decision**: `openid-client` library (Passport.js strategy) with generic OIDC discovery endpoint; configuration-driven issuer URL

**Rationale**:
- The spec states "company's existing SSO" without specifying a vendor. The OIDC discovery document (`/.well-known/openid-configuration`) is the standard way to configure any compliant provider (Okta, Azure AD, Auth0, Keycloak) without code changes.
- `openid-client` is the reference TypeScript OIDC implementation; it handles PKCE, token refresh, and session management correctly.
- Access tokens are validated server-side on every request (introspection or local JWT verification with the provider's public keys) — no client-side trust.
- Session uses `@fastify/session` backed by Redis; session cookie is `HttpOnly`, `Secure`, `SameSite=Strict`.

**Token flow**:
1. SPA redirects to `/v1/auth/login` → server initiates OIDC Authorization Code flow with PKCE.
2. Provider callback lands at `/v1/auth/callback` → server exchanges code for tokens, creates server-side session, sets cookie.
3. SPA receives session cookie; API uses cookie session, not bearer tokens in JS — eliminates XSS token theft vector.
4. Access token ≤ 15 min; server-side refresh via refresh token before expiry.

---

## TECH-004: HR System Integration Pattern

**Decision**: Polling adapter with circuit breaker + local cache; SCIM provisioning as stretch goal

**Rationale**:
- The spec does not specify the HR system's capabilities. A polling REST adapter is the most defensive approach: it works regardless of whether the HR system supports webhooks or SCIM push.
- Manager-employee relationships change infrequently (org restructures); polling every 15 minutes is sufficient and avoids tight coupling.
- Circuit breaker (opossum, half-open after 60 s) prevents HR system unavailability from degrading the leave tracker. Last-known relationships are cached in Redis with TTL = 24 hours; a visible warning banner is shown when the cache is stale (spec edge case).
- On recovery, the poller reconciles pending requests that had a manager change during the outage (spec edge case: transfer to new manager).

**Fallback strategy**:
- Fresh data: HR API healthy → relationship fetched at login + cached.
- Stale data (HR API down): cached relationship used → warning rendered in UI.
- Cache miss + HR API down: new logins blocked with a clear error page (spec edge case).

---

## GDPR-001: Right to Erasure vs. 7-Year Audit Log Retention

**Decision**: Pseudonymise user identifiers in audit events at write time; retain a separate encryption key per user that is deleted on erasure request

**Rationale**:
- Constitution Principle IX requires immutable, append-only audit events for 7 years. GDPR Article 17 grants data subjects the right to erasure. These are in direct conflict for audit records containing personal identifiers.
- Resolution: audit events store a pseudonymous `actor_token` (HMAC-SHA256 of `user_id` + a per-user key stored in the vault). When a user requests erasure, the per-user HMAC key is deleted from the vault. Existing audit events remain intact and immutable (satisfying IX) but the `actor_token` can no longer be reversed to a natural person (satisfying GDPR Article 17 for identifiable data).
- The leave reason field (free text) is stored in the `leave_requests` table, not in audit events. It is deleted/anonymised on erasure request (replace with `[REDACTED]`). This satisfies data minimisation in audit scope.
- This pattern is consistent with GDPR Recital 26 (pseudonymous data), confirmed by EDPB guidance on pseudonymisation as a tool for balancing retention with erasure.

**Implementation notes**:
- Per-user HMAC keys are created at first login and stored in the vault under path `leave-tracker/users/{user_id}/audit-key`.
- `AuditService.writeEvent()` always resolves the key from vault before writing; if the key is absent (erased user), the event records `actor_token: "ERASED"`.
- A scheduled job at fiscal year close flags balances for users not in the current HR system for admin review before archival.

---

## TECH-005: Email Notification Service

**Decision**: Nodemailer with a configurable SMTP relay (default); AWS SES adapter available via strategy pattern

**Rationale**:
- The spec requires email for v1 only; push/Slack/SMS are explicitly out of scope.
- Nodemailer is transport-agnostic; swapping SMTP relay for SES requires only a new transporter implementation (Constitution Principle III — Open/Closed).
- Notifications are dispatched via a BullMQ queue worker, not inline in the request path. This ensures: (a) the HTTP response returns before email delivery (SC-006 ≤ 60s is a delivery SLA, not a request SLA), (b) retry on transient SMTP failures (exponential backoff, max 5 attempts), (c) idempotency keys prevent duplicate emails on worker restart.

**Notification events and templates**:
| Event | Recipient | Template |
|-------|-----------|----------|
| Leave request submitted | Manager | `notify-manager-new-request.html` |
| Leave request approved | Employee | `notify-employee-approved.html` |
| Leave request rejected | Employee | `notify-employee-rejected.html` |
| Leave request cancelled | Manager | `notify-manager-cancelled.html` |

---

## TECH-006: Overlap Detection Algorithm

**Decision**: Database-level date-range overlap query using `tsrange` / explicit date arithmetic; enforced by a unique partial index + application-layer guard

**Rationale**:
- Overlap condition: two date ranges `[A_start, A_end]` and `[B_start, B_end]` overlap iff `A_start <= B_end AND B_start <= A_end`.
- A PostgreSQL partial unique index on `(employee_id, date_range)` WHERE `status IN ('PENDING', 'APPROVED')` is used as the final integrity gate, ensuring no overlap can be inserted even under concurrent submissions.
- The application-layer `OverlapValidator` runs the same check before INSERT and returns a descriptive error (including conflicting date range) to the user, satisfying SC-005 and providing UX feedback.
- Using `tsrange` PostgreSQL type enables the `&&` (overlap) operator for both the constraint and queries, keeping the logic in one place (Constitution Principle XII).

---

## TECH-007: Leave Balance Calculation

**Decision**: Computed dynamically from approved/pending requests at query time; no denormalised balance counter

**Rationale**:
- Balance = `annual_allowance - approved_days_used - pending_days` is derived from leave request records. Storing it as a separate counter requires synchronising two writes atomically on every approval/rejection, creating a double-write consistency problem.
- Computed balance is always consistent with the source of truth (leave requests). For the 1,000–10,000 user scale, a per-user balance query (single aggregate over `leave_requests` filtered by `employee_id + leave_type + fiscal_year`) executes in < 10 ms with proper indexing.
- The `leave_balance_configs` table stores only the annual allowance per employee/leave-type/fiscal-year (set by admin). Dynamic computation from that baseline is the only calculation path.

---

## THREAT-001: STRIDE Threat Model Summary

**Scope**: Leave Tracker web application — SSO integration, HR system integration, leave request lifecycle, manager approval, audit log, email notifications.

| Threat | Category | Risk | Mitigation |
|--------|----------|------|------------|
| Token replay / session hijacking | Spoofing | High | HttpOnly+Secure cookie; short-lived access tokens (≤ 15 min); CSRF token on mutation endpoints |
| IDOR: employee accesses another's leave data | Tampering | Critical | Row-level RBAC checks in every service method (not just route middleware); automated access-control tests (SC-009) |
| Manager escalation: approves non-direct-report | Elevation | Critical | `manager_id` verified against HR cache on every approval operation; FR-021 enforced in domain layer |
| Audit log tampering | Repudiation | High | Append-only PostgreSQL role; no UPDATE/DELETE privilege on `audit` schema; audit DB user separate from app user |
| Injection via leave reason field | Injection | Medium | Input sanitised server-side (strip HTML); parameterised queries via Prisma; CSP header on frontend |
| HR system SSRF | Information Disclosure | Medium | HR client URL is a static configuration value from vault; no user-controlled redirect targets |
| Notification content leakage | Information Disclosure | Low | Email templates contain only status and date range; no leave reason in email body (minimisation) |
| DoS via large date ranges | Denial of Service | Medium | Max leave duration enforced: 365 calendar days per request; rate limiting at API gateway |
| Brute-force manager comment endpoint | Denial of Service | Low | Rate limiting per authenticated user at API gateway; BullMQ queue depth alerting |

**Residual risk**: Accepted for v1 — email delivery failure (retried up to 5 times; undelivered jobs trigger alerting after exhaustion); HR system total outage blocks new logins (documented in runbook).
