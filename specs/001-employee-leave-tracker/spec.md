# Feature Specification: Employee Leave Tracker

**Feature Branch**: `001-employee-leave-tracker`  
**Created**: 2026-05-10  
**Status**: Draft  
**Input**: User description: "Build an Employee Leave Tracker web application for our organization."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Employee Submits a Leave Request (Priority: P1)

An employee logs in via company SSO and navigates to the leave request form. They select a leave type (e.g., Vacation), choose a start and end date, optionally enter a reason, and submit. The system validates that the requested dates do not overlap with any existing approved or pending requests for that employee, then creates the request in a "Pending" state and notifies the employee's manager.

**Why this priority**: Core action that every other workflow depends on. Without successful request submission, approval, balance tracking, and calendar views have no data to operate on.

**Independent Test**: Can be fully tested by logging in as an employee, submitting a leave request for future dates, and verifying the request appears in the employee's history with "Pending" status and the manager receives a notification.

**Acceptance Scenarios**:

1. **Given** an employee is logged in and has available Vacation balance, **When** they submit a leave request for 3 business days with a valid date range and no overlapping requests, **Then** the request is created with "Pending" status, the employee's available balance shows a pending deduction, and the manager receives a notification.
2. **Given** an employee attempts to submit a leave request, **When** the requested date range overlaps with an existing pending or approved request for that employee, **Then** the submission is rejected with a clear message identifying the conflict dates.
3. **Given** an employee has zero remaining balance for a leave type, **When** they attempt to submit a request of that type, **Then** the submission is rejected with a message showing the current balance.
4. **Given** an employee submits a request with only a start date equal to the end date, **When** the submission is processed, **Then** a single-day leave request is created successfully.

---

### User Story 2 - Manager Reviews and Actions Pending Requests (Priority: P2)

A manager logs in and sees a consolidated list of all pending leave requests from their direct reports. For each request they can see the employee name, leave type, date range, duration, and optional reason. They select a request, enter a comment, and either approve or reject it. The requesting employee is immediately notified of the decision.

**Why this priority**: Unactioned requests block employees from planning; this is the central value-add for managers and completes the approval lifecycle.

**Independent Test**: Can be fully tested by having a manager log in after a direct report submits a request, approving or rejecting it with a comment, and verifying the employee's request status updates and notification is sent.

**Acceptance Scenarios**:

1. **Given** a manager is logged in and a direct report has a pending leave request, **When** the manager opens the pending requests view, **Then** the request appears with employee name, leave type, date range, duration, and reason.
2. **Given** a manager is reviewing a pending request, **When** they enter a comment and click Approve, **Then** the request status changes to "Approved", the employee's leave balance is reduced by the approved days, and the employee receives an approval notification with the comment.
3. **Given** a manager is reviewing a pending request, **When** they enter a comment and click Reject, **Then** the request status changes to "Rejected", the employee's balance is unchanged, and the employee receives a rejection notification with the comment.
4. **Given** a manager attempts to approve or reject a request, **When** no comment is entered, **Then** the action is blocked and the manager is prompted to provide a comment.
5. **Given** a manager is logged in, **When** they view pending requests, **Then** they can only see requests from their own direct reports, not from other teams.

---

### User Story 3 - Employee Views Leave Balance and History (Priority: P3)

An employee can view a dashboard showing their current remaining balance for each leave type (Vacation, Sick Leave, Personal Day, Bereavement) for the current fiscal year, alongside a chronological history of all their leave requests with current status, dates, and any manager comments.

**Why this priority**: Employees need this information to make informed decisions about submitting requests; it also reduces manager queries about available balance.

**Independent Test**: Can be fully tested immediately after an employee logs in by verifying the dashboard displays accurate balances per leave type and a complete history of their past requests.

**Acceptance Scenarios**:

1. **Given** an employee is logged in, **When** they view their leave dashboard, **Then** they see the remaining balance for each of the four leave types for the current fiscal year.
2. **Given** an employee has submitted and had requests approved, **When** they view their history, **Then** all requests appear in reverse-chronological order with status (Pending, Approved, Rejected, Cancelled), date range, leave type, and any manager comment.
3. **Given** a leave request is approved, **When** the employee views their balance, **Then** the used days are deducted and the remaining balance is updated immediately.

---

### User Story 4 - Manager Views Team Calendar (Priority: P4)

A manager views a calendar showing which direct reports are on approved leave on any given date. The calendar allows navigation by month and highlights days when team members are absent, enabling the manager to make informed approval decisions and plan team capacity.

**Why this priority**: Provides the manager with team-level visibility needed to make well-informed approval decisions and plan work allocation.

**Independent Test**: Can be fully tested by navigating to the team calendar after at least one leave request has been approved, verifying the absent employee's name appears on the correct dates.

**Acceptance Scenarios**:

1. **Given** a manager is logged in and one or more direct reports have approved leave, **When** the manager opens the team calendar, **Then** the calendar shows each direct report's absence on the approved dates, labelled with their name and leave type.
2. **Given** a manager is viewing the team calendar, **When** they navigate to a different month, **Then** the calendar updates to show absences for that month.
3. **Given** a manager is logged in, **When** they view the team calendar, **Then** only their direct reports' absences are shown, not those of other teams.

---

### User Story 5 - Employee Cancels a Pending Request (Priority: P5)

An employee can cancel a leave request that is still in "Pending" status (i.e., not yet actioned by their manager). Once cancelled, the request moves to "Cancelled" status, the pending balance deduction is reversed, and the manager receives a notification that the request was withdrawn.

**Why this priority**: Employees need the ability to correct mistakes or change plans without requiring manager intervention for requests that have not yet been processed.

**Independent Test**: Can be fully tested by submitting a request, then cancelling it before manager approval, verifying the status changes to "Cancelled" and the balance is restored.

**Acceptance Scenarios**:

1. **Given** an employee has a leave request in "Pending" status, **When** they choose to cancel it, **Then** the request status changes to "Cancelled", the pending balance is restored, and the manager is notified.
2. **Given** an employee has a leave request in "Approved" status, **When** they attempt to cancel it, **Then** the cancellation is rejected with a message stating that approved requests cannot be self-cancelled.
3. **Given** an employee cancels a pending request, **When** the action is complete, **Then** an immutable audit entry is recorded capturing the cancellation event.

---

### Edge Cases

- What happens when a manager is also an employee and submits their own leave request? (The manager's own manager must approve it.)
- What happens if an employee's manager changes mid-fiscal-year while they have pending requests? (Pending requests transfer to the new manager.)
- What happens if a leave request spans across a fiscal year boundary? (Request is split or rejected with guidance — default: reject and prompt to submit two separate requests.)
- What happens if a manager has no direct reports? (The pending requests view and team calendar are empty with an informational message.)
- What happens if the HR system is temporarily unavailable? (System uses the last known manager relationship with a visible warning; new logins are blocked until HR system recovers.)
- What happens if an employee is deleted from the HR system mid-request? (Outstanding requests remain visible to the previous manager for archival purposes; no new requests can be submitted.)

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST allow authenticated employees to submit leave requests by specifying leave type, start date, end date, and an optional reason.
- **FR-002**: System MUST prevent submission of leave requests whose date range overlaps with any existing pending or approved request for the same employee.
- **FR-003**: System MUST validate that the employee has sufficient remaining balance for the requested leave type and duration before accepting a submission.
- **FR-004**: System MUST display an employee's current remaining and used balance for each of the four leave types for the active fiscal year.
- **FR-005**: System MUST display a complete, chronological history of an employee's leave requests including status, dates, leave type, duration, and any manager comment.
- **FR-006**: System MUST allow employees to cancel their own leave requests that are in "Pending" status.
- **FR-007**: System MUST prevent employees from cancelling leave requests that are in "Approved", "Rejected", or "Cancelled" status.
- **FR-008**: System MUST allow managers to view all "Pending" leave requests from their direct reports in a single list view.
- **FR-009**: System MUST allow managers to approve a pending leave request, requiring a non-empty comment, and update the request status to "Approved".
- **FR-010**: System MUST allow managers to reject a pending leave request, requiring a non-empty comment, and update the request status to "Rejected".
- **FR-011**: System MUST provide managers with a calendar view displaying approved absences of their direct reports by date.
- **FR-012**: System MUST support four leave types: Vacation, Sick Leave, Personal Day, and Bereavement.
- **FR-013**: System MUST assign a configurable annual leave balance per employee per leave type at the start of each fiscal year.
- **FR-014**: System MUST send a notification to the employee's manager when a leave request is submitted.
- **FR-015**: System MUST send a notification to the employee when their leave request is approved or rejected.
- **FR-016**: System MUST send a notification to the manager when an employee cancels a pending request.
- **FR-017**: System MUST authenticate all users via the company's existing SSO using OAuth 2.0 / OIDC with short-lived access tokens (≤ 15 minutes).
- **FR-018**: System MUST retrieve and maintain manager-employee relationships from the HR system.
- **FR-019**: System MUST enforce role-based access control: employees may only view and manage their own leave data; managers may view leave data for their direct reports only.
- **FR-020**: System MUST produce an immutable audit log entry for every leave request state transition (Submitted → Pending, Pending → Approved, Pending → Rejected, Pending → Cancelled) capturing: entity ID, old state, new state, actor ID, timestamp (UTC), and originating IP address.
- **FR-021**: System MUST restrict managers from viewing or modifying leave data of employees outside their direct-report hierarchy.

### Key Entities *(include if feature involves data)*

- **Employee**: Organisational user; has an identity from SSO and attributes (name, department) sourced from the HR system; linked to a manager; holds leave balances per fiscal year.
- **Manager**: An employee designation; a manager oversees one or more direct reports and has additional permissions to review and action their requests.
- **Leave Request**: A request from an employee for absence; has a leave type, date range (start and end inclusive), optional reason, current status (Pending / Approved / Rejected / Cancelled), submission timestamp, and associated manager decision comment.
- **Leave Balance**: A per-employee, per-leave-type, per-fiscal-year record tracking total allowance, days used (by approved requests), and days pending; computed dynamically from approved and pending requests against the configured allowance.
- **Leave Type**: One of four named categories — Vacation, Sick Leave, Personal Day, Bereavement — each carrying a configurable default annual allowance.
- **Audit Event**: An immutable record of every state change to a Leave Request; contains entity type, entity ID, old state, new state, actor ID, UTC timestamp, and originating IP address.
- **Fiscal Year Configuration**: Per-organisation setting defining the fiscal year start date and per-leave-type default annual allowances.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Employees can submit a leave request in under 2 minutes from login to confirmation.
- **SC-002**: Managers can view, approve, or reject any pending request from a single screen without navigating away.
- **SC-003**: Leave balance and history are displayed to the employee within 3 seconds of accessing their dashboard.
- **SC-004**: Team calendar for a manager with up to 50 direct reports loads within 3 seconds.
- **SC-005**: The system prevents 100% of overlapping leave request submissions for the same employee.
- **SC-006**: Notifications are delivered within 60 seconds of a leave request state change.
- **SC-007**: 90% of first-time users successfully submit a leave request without requesting assistance.
- **SC-008**: All leave request state changes are captured in the audit log with zero gaps; audit entries are immutable and retained for a minimum of 7 years (aligned with Principle IX of the Constitution).
- **SC-009**: The system enforces role-based access such that zero cross-team data leaks occur (verified by automated access-control tests).

## Assumptions

- The company's existing SSO system supports OAuth 2.0 / OIDC; no alternative authentication path is required.
- The HR system exposes a queryable API to retrieve manager-employee relationships; this API is available at the time of integration.
- A manager is always an employee and can submit their own leave requests, which are routed to their own manager for approval.
- The fiscal year begins on 1 January unless explicitly configured otherwise by the organisation.
- Leave balances do not automatically roll over between fiscal years; unused days lapse at fiscal year end.
- Annual leave balances are configured by a system administrator; a dedicated balance-management UI for HR admins is out of scope for v1.
- Half-day leave requests are out of scope for v1; leave is tracked in whole calendar days.
- Bereavement leave has an annual allowance defined like other leave types; the amount is configurable by the administrator.
- Email is the notification channel for v1; push notifications, SMS, or Slack integration are out of scope for v1.
- The system is a web application accessible via a browser; native mobile apps are out of scope for v1.
- Personal data stored in the system (names, dates, reasons) is subject to the organisation's data privacy obligations (GDPR / CCPA where applicable); data minimisation principles apply.
- All data at rest is encrypted and all data in transit uses TLS 1.3+ in accordance with Constitution Principle VI.
