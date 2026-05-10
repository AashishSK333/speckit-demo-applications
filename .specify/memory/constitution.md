<!--
SYNC IMPACT REPORT
==================
Version change: [TEMPLATE] → 1.0.0
Added principles: I through XII (12 principles across Code, Testing, Architecture, Security, Data, Observability)
Added sections: Security & Compliance Guardrails, Data Governance, Development Workflow & Quality Gates
Templates requiring updates:
  ✅ plan-template.md — Constitution Check gates now reference fintech-specific principles
  ✅ spec-template.md — No structural changes needed; FR numbering convention compatible
  ✅ tasks-template.md — No structural changes needed; observability + security tasks align with Phase N polish
Deferred items: None — all placeholders resolved.
-->

# FinTech Platform Constitution

## Core Principles

### I. Single Responsibility (MUST enforce)

Every module, class, service, and function MUST have exactly one reason to change.
Financial logic (calculations, rule engines, ledger operations) MUST be isolated from
transport, persistence, and orchestration layers. A payment processor does not validate
identity; an identity service does not calculate fees.

- Each service owns one bounded context: Payments, Accounts, Risk, Reporting, Notifications.
- A function longer than 40 lines or with more than one abstraction level MUST be split.
- Shared utilities are allowed only when they carry zero business logic.

### II. KISS — Keep It Simple (MUST enforce)

The simplest correct solution is always preferred. Complexity MUST be justified with a
written rationale stored in the Constitution Complexity Tracking table (plan.md).

- No speculative abstractions: YAGNI applies. Build for today's requirement, not a
  hypothetical future one.
- Prefer explicit branching over meta-programming, reflection, or dynamic dispatch in
  financial calculation paths — auditability requires readable code.
- Configuration over convention where convention obscures intent.
- Cyclomatic complexity MUST NOT exceed 10 per function; lint gates enforce this.

### III. SOLID Design (MUST follow)

All object-oriented and service-oriented code MUST honour all five SOLID rules:

- **S** — Single Responsibility (see Principle I).
- **O** — Open/Closed: Extend behaviour via new implementations, not by editing existing
  financial rule modules. Use strategy or decorator patterns for fee tiers, rate tables,
  and risk rules.
- **L** — Liskov Substitution: Subtypes MUST be substitutable without altering
  correctness. Payment gateway adapters are the canonical test case.
- **I** — Interface Segregation: Clients MUST NOT depend on methods they do not use.
  Ledger read and write interfaces MUST be separate.
- **D** — Dependency Inversion: High-level orchestration MUST depend on abstractions;
  infrastructure (DB, message broker, third-party API) MUST depend on domain interfaces,
  not the reverse.

### IV. Test-First Development (NON-NEGOTIABLE)

TDD is mandatory for all financial calculation, risk-scoring, and compliance logic.
The Red-Green-Refactor cycle is strictly enforced.

- Tests MUST be written and reviewed before implementation begins.
- Implementation code is committed only after tests fail as expected.
- Every monetary calculation MUST have a property-based test covering edge amounts
  (zero, negative, max precision, currency boundary).
- Test coverage gate: 90% line coverage minimum; 100% branch coverage for all payment
  and ledger paths.
- No production deploy permitted if any test is marked `skip` without an approved
  exception ticket.

### V. Integration & Contract Testing (MUST have)

Inter-service boundaries in a fintech system are high-risk failure points. Every
published API contract MUST be covered by a consumer-driven contract test.

- Focus areas requiring integration tests:
  - Payment gateway adapter contracts (charge, refund, dispute).
  - Ledger double-entry consistency (debit = credit invariant).
  - Regulatory reporting data pipeline end-to-end.
  - Identity/KYC service response contracts.
- Contract tests run in CI before any service is promoted to staging.
- Schema changes to shared event types require a major version bump and a deprecation
  window of at least one release cycle.

### VI. Security by Design (NON-NEGOTIABLE)

Security is not a layer added at the end; it is a first-class design constraint.

- OWASP Top 10 mitigations MUST be verified in every PR touching API endpoints.
- All financial data at rest MUST be encrypted (AES-256 minimum).
- All data in transit MUST use TLS 1.3+; TLS 1.0/1.1 MUST be disabled.
- Secrets (API keys, DB credentials, signing keys) MUST live in a vault (e.g., AWS
  Secrets Manager, HashiCorp Vault). No secrets in source code or environment variable
  files committed to the repository.
- Authentication MUST use OAuth 2.0 / OIDC with short-lived tokens (≤15 min access tokens).
- All privileged operations (admin actions, large transfers, config changes) MUST require
  MFA and produce an immutable audit log entry.
- Dependency vulnerability scans (SCA) MUST pass in CI; critical CVEs block the build.

### VII. Compliance & Regulatory Guardrails (MUST enforce)

The platform MUST be designed and operated in compliance with applicable regulations.

- **PCI DSS**: Cardholder data MUST be tokenised at the point of capture; raw PAN MUST
  never touch application servers. Quarterly ASV scans are mandatory.
- **AML / KYC**: Every new customer account MUST pass identity verification before funds
  movement is permitted. Transaction monitoring rules MUST flag and hold suspicious
  patterns within 60 seconds.
- **GDPR / CCPA**: Personal data MUST be stored with explicit lawful basis. Data deletion
  and portability requests MUST be fulfilled within 30 days. Data minimisation: collect
  only what is required for the service.
- **SOX (where applicable)**: All financial reports MUST have a documented, auditable
  data lineage from raw transaction to reported figure.
- Compliance requirements surface as Functional Requirements (FR-*) in every feature
  spec that touches user data or fund flows.

### VIII. Observability-First (MUST have)

Every service MUST emit structured logs, metrics, and traces from day one. Debugging
production financial issues without observability is not acceptable.

- Structured JSON logging with mandatory fields: `trace_id`, `correlation_id`,
  `service`, `level`, `timestamp` (ISO 8601 UTC), `user_id` (hashed), `amount`
  (where applicable), `currency`.
- Distributed tracing MUST cover the full request path across service boundaries.
- Business metrics MUST be instrumented: payment success rate, authorisation latency
  (p50/p95/p99), failed KYC rate, ledger reconciliation drift.
- Alerting thresholds MUST be defined before a service goes to production.
- Logs containing financial data MUST be masked before shipping to log aggregators
  (mask PAN, account numbers, SSN).

### IX. Immutable Audit Trail (NON-NEGOTIABLE)

Every state change to a financial entity (account, transaction, ledger entry, risk
decision) MUST produce an immutable audit event.

- Audit events are append-only; no update or delete is permitted on the audit log.
- Events MUST contain: entity type, entity ID, old state, new state, actor ID,
  timestamp (UTC), and IP address.
- Audit log retention: minimum 7 years (align with local regulatory requirements).
- Audit events MUST be stored in a separate, access-controlled store from operational data.

### X. Fault Tolerance & Resilience (MUST design for)

Financial services MUST continue operating correctly under partial failure. Money
must not be lost or duplicated due to transient infrastructure failures.

- All external API calls MUST use idempotency keys to prevent duplicate charges.
- Payment and ledger operations MUST implement the Saga pattern or two-phase commit
  to ensure atomicity across service boundaries.
- Circuit breakers MUST be configured for every third-party dependency (payment gateway,
  KYC provider, notification service).
- Retry policies MUST use exponential backoff with jitter; max 3 retries for payment
  APIs, then fail and enqueue for manual review.
- RPO (Recovery Point Objective) ≤ 1 minute; RTO (Recovery Time Objective) ≤ 15 minutes
  for Tier-1 services (payment processing, account management).

### XI. API Design Standards (MUST follow)

All external and internal APIs MUST follow consistent design standards to ensure
interoperability, safety, and evolvability.

- RESTful APIs: resource-oriented URLs, correct HTTP verb semantics, versioned via URI
  (`/v1/`, `/v2/`). Breaking changes always require a new major version.
- All monetary amounts MUST be represented as integers in the smallest currency unit
  (cents, pence, paisa) with an explicit `currency` field (ISO 4217). Never use
  floating-point for money.
- Request/response schemas MUST be defined in OpenAPI 3.1 and co-located with the
  service. Schema is the source of truth; code is generated from it.
- Pagination MUST be cursor-based for all list endpoints to support large ledger queries
  safely.
- Rate limiting MUST be applied at the API gateway layer; limits documented per endpoint.

### XII. DRY — Don't Repeat Yourself (MUST enforce)

Duplication in financial logic is a compliance and correctness risk. Every piece of
knowledge MUST have a single, authoritative representation.

- Shared financial calculation libraries (tax, FX, fee) MUST be extracted into
  versioned internal packages. Copy-paste of calculation logic is prohibited.
- Shared data schemas (event types, common entities) MUST be defined in a schema
  registry and referenced, not duplicated.
- Configuration values (limits, thresholds, rate tables) MUST live in a central
  configuration or feature-flag service, not hard-coded per service.

## Security & Compliance Guardrails

### Threat Modelling

Every feature touching fund movement or personal data MUST complete a STRIDE threat
model before the implementation plan is approved. The threat model summary is attached
to the feature spec.

### Penetration Testing

- Internal pen-test on any new external-facing surface before production launch.
- Annual third-party pen-test of the full platform.
- Critical and high findings MUST be remediated before the affected release ships.

### Secrets Rotation

All secrets MUST support zero-downtime rotation. Rotation cadence:
- Payment gateway API keys: 90 days.
- Database credentials: 180 days.
- TLS certificates: before expiry with automated renewal (e.g., Let's Encrypt / ACM).
- Signing keys (JWT, webhook): 365 days with overlap period.

### Data Classification

| Class | Examples | Controls |
|-------|----------|----------|
| Critical | PAN, CVV, signing keys | Vault-only; never logged |
| Sensitive | Account number, SSN, DOB | Encrypted at rest; masked in logs |
| Internal | Transaction ID, user ID | Access-controlled; audited |
| Public | Product names, rate tables | No special controls |

## Development Workflow & Quality Gates

### Branch Strategy

- `main` is always deployable; direct pushes are blocked.
- Feature branches: `feature/###-short-name` (### = ticket ID).
- Hotfix branches: `hotfix/###-short-description`.
- All merges via Pull Request with at least two approvals.

### Pull Request Requirements

Every PR MUST satisfy all of the following gates before merge:

1. **Lint & format** — zero violations (ESLint, Prettier, Ruff, or language equivalent).
2. **Static analysis** — no new findings above "low" severity (SonarQube or equivalent).
3. **Unit tests** — all pass; coverage thresholds met.
4. **Integration tests** — all contract tests pass against current service stubs.
5. **Security scan** — SCA passes; no critical/high CVEs introduced.
6. **Compliance check** — reviewer confirms feature spec compliance mapping is present
   (FR-* linked to regulatory requirement).
7. **Threat model** — present for PRs introducing new data flows or external surfaces.

### Definition of Done

A feature is done when:
- All acceptance scenarios pass in staging.
- Audit log events are verified for every state change.
- Runbook entry created or updated.
- Observability dashboards updated with new metrics.
- On-call engineer briefed if the feature introduces new failure modes.

### Environments

| Environment | Purpose | Data |
|-------------|---------|------|
| `dev` | Local and CI | Synthetic only |
| `staging` | QA and integration | Anonymised production copy |
| `production` | Live traffic | Real; access restricted |

No real customer data is permitted in `dev` or `staging`. Violations are an
incident-level event requiring immediate remediation.

## Governance

This constitution supersedes all other development practices, coding standards, and
operational procedures. When a conflict arises, this document takes precedence.

**Amendment procedure**:
1. Raise a constitution amendment PR with: motivation, impact analysis, compliance
   implications, and a migration plan for existing code.
2. Requires approval from the Tech Lead, Security Lead, and Compliance Officer.
3. Version is bumped according to semantic versioning rules defined in this document.
4. All dependent templates (plan, spec, tasks) MUST be reviewed and updated on the
   same PR or within one release cycle.

**Compliance review**: Constitution compliance is verified on every PR by the designated
reviewer. Quarterly audits review overall adherence and flag drift.

**Versioning policy**:
- MAJOR: Removal or incompatible redefinition of an existing principle.
- MINOR: New principle or materially expanded section added.
- PATCH: Wording clarification, typo correction, non-semantic refinement.

**Complexity justification**: Any violation of KISS or SRP MUST be documented in the
Complexity Tracking table of the relevant plan.md before implementation begins.

**Runtime guidance**: See `CLAUDE.md` and service-specific runbooks for day-to-day
operational guidance that complements this constitution.

**Version**: 1.0.0 | **Ratified**: 2026-05-10 | **Last Amended**: 2026-05-10
