# Data Model: Employee Leave Tracker

**Phase**: 1 | **Date**: 2026-05-10 | **Plan**: [plan.md](./plan.md)

All entities derived from `spec.md §Key Entities` and functional requirements.

---

## Entity Overview

```
FiscalYearConfig ─────────────────────────────────────────────────────┐
                                                                       │
LeaveTypeConfig ──────────┐                                            │
                          ▼                                            ▼
User ──────────────► LeaveBalance (per user + type + fiscal year)      │
 │                                                                     │
 │ manager_id            ┌──────── LeaveRequest ◄────────────── User  │
 └──────────────────────►│              │                              │
                         │              ▼                              │
                         │         AuditEvent                         │
                         │              │                              │
                         └──────────────┼──────────────────────────────┘
                                        ▼
                                  NotificationJob (queue, not persisted long-term)
```

---

## Entities

### User

Sourced from SSO (identity) + HR system (attributes, manager relationship). Cached locally for availability during HR system outages.

| Field | Type | Notes |
|-------|------|-------|
| `id` | `uuid` PK | Internal identifier |
| `sso_subject` | `text` UNIQUE NOT NULL | OIDC `sub` claim from SSO provider |
| `email` | `text` NOT NULL | Masked in logs |
| `full_name` | `text` NOT NULL | From HR system |
| `department` | `text` | From HR system |
| `manager_id` | `uuid` FK → User | Nullable (CEO / root has no manager) |
| `hr_sync_at` | `timestamptz` | Last successful sync from HR system |
| `is_active` | `boolean` DEFAULT true | Set false when removed from HR system |
| `created_at` | `timestamptz` NOT NULL | |
| `updated_at` | `timestamptz` NOT NULL | |

**Indexes**: `sso_subject` (unique), `manager_id`

**Rules**:
- A manager is a User whose `id` appears as another User's `manager_id`.
- A User with `is_active = false` cannot submit new requests; existing requests remain visible for archival.

---

### LeaveType

Enumerated leave categories. Stored as a reference table to allow future extension without schema migration.

| Field | Type | Notes |
|-------|------|-------|
| `id` | `uuid` PK | |
| `code` | `text` UNIQUE NOT NULL | `VACATION`, `SICK_LEAVE`, `PERSONAL_DAY`, `BEREAVEMENT` |
| `label` | `text` NOT NULL | Display name |
| `default_annual_days` | `integer` NOT NULL | System-wide default; overridden by `LeaveBalance.annual_allowance` |

**Seeded values** (v1):

| Code | Label | Default Annual Days |
|------|-------|---------------------|
| `VACATION` | Vacation | 15 |
| `SICK_LEAVE` | Sick Leave | 10 |
| `PERSONAL_DAY` | Personal Day | 3 |
| `BEREAVEMENT` | Bereavement | 5 |

---

### FiscalYearConfig

Per-organisation setting defining the fiscal year. Single row for v1 (single-tenant).

| Field | Type | Notes |
|-------|------|-------|
| `id` | `uuid` PK | |
| `fiscal_year_start_month` | `integer` NOT NULL DEFAULT 1 | 1 = January |
| `fiscal_year_start_day` | `integer` NOT NULL DEFAULT 1 | |
| `created_at` | `timestamptz` NOT NULL | |
| `updated_at` | `timestamptz` NOT NULL | |

---

### LeaveBalance

Per-employee, per-leave-type, per-fiscal-year record. Stores the **configured allowance** only; remaining balance is computed dynamically (see research.md §TECH-007).

| Field | Type | Notes |
|-------|------|-------|
| `id` | `uuid` PK | |
| `employee_id` | `uuid` FK → User NOT NULL | |
| `leave_type_id` | `uuid` FK → LeaveType NOT NULL | |
| `fiscal_year` | `integer` NOT NULL | e.g., `2026` |
| `annual_allowance` | `integer` NOT NULL | Days granted; set by admin at fiscal year start |
| `created_at` | `timestamptz` NOT NULL | |
| `updated_at` | `timestamptz` NOT NULL | |

**Indexes**: Unique on `(employee_id, leave_type_id, fiscal_year)`

**Computed (not stored)**:
- `days_approved`: `SUM(calendar_days)` of `LeaveRequest` WHERE `employee_id` + `leave_type_id` + `fiscal_year` + `status = APPROVED`
- `days_pending`: same WHERE `status = PENDING`
- `days_remaining`: `annual_allowance - days_approved - days_pending`

---

### LeaveRequest

Core entity representing a single leave application.

| Field | Type | Notes |
|-------|------|-------|
| `id` | `uuid` PK | |
| `employee_id` | `uuid` FK → User NOT NULL | Requester |
| `leave_type_id` | `uuid` FK → LeaveType NOT NULL | |
| `start_date` | `date` NOT NULL | Inclusive |
| `end_date` | `date` NOT NULL | Inclusive; ≥ `start_date` |
| `calendar_days` | `integer` GENERATED | `end_date - start_date + 1` (whole days) |
| `reason` | `text` | Optional; personal data — subject to GDPR erasure |
| `status` | `leave_status` ENUM NOT NULL | `PENDING` \| `APPROVED` \| `REJECTED` \| `CANCELLED` |
| `manager_comment` | `text` | Required on APPROVED or REJECTED transitions |
| `actioned_by_id` | `uuid` FK → User | Manager who approved/rejected; NULL for PENDING/CANCELLED |
| `actioned_at` | `timestamptz` | NULL until actioned |
| `submitted_at` | `timestamptz` NOT NULL | |
| `updated_at` | `timestamptz` NOT NULL | |

**Indexes**:
- `employee_id`
- `(employee_id, status)` — for balance computation and employee history queries
- `(actioned_by_id, status)` — for manager pending-requests view
- Partial unique on `(employee_id, start_date, end_date)` WHERE `status IN ('PENDING', 'APPROVED')` — enforces no overlap at DB level

**State transitions**:
```
            submit
  ────► PENDING ─────► APPROVED
              │
              ├────► REJECTED
              │
              └────► CANCELLED  (employee-initiated only)
```

**Validation rules** (enforced in domain layer):
- `end_date >= start_date`
- `calendar_days <= 365` (anti-DoS)
- No overlap with existing PENDING or APPROVED requests for the same employee (FR-002)
- Sufficient balance for leave type in current fiscal year (FR-003)
- Cannot cancel unless `status = PENDING` (FR-007)
- Manager can only action requests from direct reports (FR-021)
- `manager_comment` required to transition to APPROVED or REJECTED (FR-009, FR-010)

---

### AuditEvent

Immutable record of every LeaveRequest state transition. Append-only; no UPDATE or DELETE permitted at the database role level.

Stored in a separate `audit` PostgreSQL schema with a dedicated append-only application role.

| Field | Type | Notes |
|-------|------|-------|
| `id` | `uuid` PK | |
| `entity_type` | `text` NOT NULL | `LEAVE_REQUEST` (extensible) |
| `entity_id` | `uuid` NOT NULL | FK reference (logical; no FK constraint to preserve immutability) |
| `old_state` | `text` | NULL for creation events |
| `new_state` | `text` NOT NULL | |
| `actor_token` | `text` NOT NULL | HMAC-SHA256 of `actor_user_id` + per-user key from vault; pseudonymised (see research.md §GDPR-001) |
| `ip_address` | `inet` NOT NULL | Originating request IP |
| `trace_id` | `text` NOT NULL | Distributed trace correlation |
| `occurred_at` | `timestamptz` NOT NULL | UTC; set by database DEFAULT NOW() |

**No `id` sequence** — UUIDs prevent sequence-based gap analysis. `occurred_at` is set by the database clock, not the application, to prevent client-side manipulation.

**Retention**: 7 years minimum (SC-008). Partition by year for efficient archival queries.

---

## Prisma Schema Outline

```prisma
// schema.prisma (condensed — full schema in backend/src/infra/db/schema.prisma)

enum LeaveStatus {
  PENDING
  APPROVED
  REJECTED
  CANCELLED
}

model User {
  id          String    @id @default(uuid())
  ssoSubject  String    @unique @map("sso_subject")
  email       String
  fullName    String    @map("full_name")
  department  String?
  managerId   String?   @map("manager_id")
  manager     User?     @relation("ManagerReports", fields: [managerId], references: [id])
  directReports User[]  @relation("ManagerReports")
  hrSyncAt    DateTime? @map("hr_sync_at")
  isActive    Boolean   @default(true) @map("is_active")
  createdAt   DateTime  @default(now()) @map("created_at")
  updatedAt   DateTime  @updatedAt @map("updated_at")

  leaveRequests     LeaveRequest[] @relation("EmployeeRequests")
  actionedRequests  LeaveRequest[] @relation("ManagerActions")
  leaveBalances     LeaveBalance[]
}

model LeaveType {
  id                String  @id @default(uuid())
  code              String  @unique
  label             String
  defaultAnnualDays Int     @map("default_annual_days")

  leaveRequests  LeaveRequest[]
  leaveBalances  LeaveBalance[]
}

model LeaveBalance {
  id               String    @id @default(uuid())
  employeeId       String    @map("employee_id")
  leaveTypeId      String    @map("leave_type_id")
  fiscalYear       Int       @map("fiscal_year")
  annualAllowance  Int       @map("annual_allowance")
  createdAt        DateTime  @default(now()) @map("created_at")
  updatedAt        DateTime  @updatedAt @map("updated_at")

  employee   User      @relation(fields: [employeeId], references: [id])
  leaveType  LeaveType @relation(fields: [leaveTypeId], references: [id])

  @@unique([employeeId, leaveTypeId, fiscalYear])
}

model LeaveRequest {
  id             String      @id @default(uuid())
  employeeId     String      @map("employee_id")
  leaveTypeId    String      @map("leave_type_id")
  startDate      DateTime    @map("start_date") @db.Date
  endDate        DateTime    @map("end_date") @db.Date
  calendarDays   Int         @map("calendar_days")
  reason         String?
  status         LeaveStatus @default(PENDING)
  managerComment String?     @map("manager_comment")
  actionedById   String?     @map("actioned_by_id")
  actionedAt     DateTime?   @map("actioned_at")
  submittedAt    DateTime    @default(now()) @map("submitted_at")
  updatedAt      DateTime    @updatedAt @map("updated_at")

  employee   User      @relation("EmployeeRequests", fields: [employeeId], references: [id])
  actionedBy User?     @relation("ManagerActions", fields: [actionedById], references: [id])
  leaveType  LeaveType @relation(fields: [leaveTypeId], references: [id])
}
```

---

## State Machine: LeaveRequest Status

| Transition | Actor | Guard |
|------------|-------|-------|
| `PENDING` → `APPROVED` | Manager | Direct report only; `manager_comment` non-empty |
| `PENDING` → `REJECTED` | Manager | Direct report only; `manager_comment` non-empty |
| `PENDING` → `CANCELLED` | Employee | Own request only |
| Any other transition | — | ERROR — invalid state transition |

Every transition produces one `AuditEvent` (written in the same PostgreSQL transaction as the status update).

---

## Indexing Strategy

| Table | Index | Rationale |
|-------|-------|-----------|
| `users` | `sso_subject` UNIQUE | OIDC login lookup |
| `users` | `manager_id` | Fetch direct reports (manager calendar, pending view) |
| `leave_requests` | `employee_id` | Employee history + balance computation |
| `leave_requests` | `(employee_id, status)` | Pending-only and approved-only sub-queries |
| `leave_requests` | `(actioned_by_id, status)` | Manager pending-requests view |
| `leave_requests` | Partial unique `(employee_id, start_date, end_date)` WHERE `status IN ('PENDING','APPROVED')` | Overlap integrity constraint |
| `leave_balances` | `(employee_id, leave_type_id, fiscal_year)` UNIQUE | Balance lookup |
| `audit_events` | `entity_id` | Audit history for a specific request |
| `audit_events` | `occurred_at` (range partition key) | Efficient archival and time-range queries |
