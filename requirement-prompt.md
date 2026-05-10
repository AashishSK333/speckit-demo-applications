# Spec Kit — Initial Requirement Prompt

## Prompt to use with `speckit.specify`

```
Build an Employee Leave Tracker web application for our organization.

Employees should be able to:
- Submit leave requests by selecting a date range, leave type, and adding an optional reason
- View their own leave history and remaining balance per leave type
- Cancel a pending (not yet approved) request

Managers should be able to:
- See all pending leave requests from their direct reports
- Approve or reject a request with a comment
- View a team calendar showing who is off on which dates

The system should:
- Support these leave types: Vacation, Sick Leave, Personal Day, Bereavement
- Each employee starts the fiscal year with a configurable balance per leave type
- Prevent overlapping leave requests for the same employee
- Send notifications when a request is submitted, approved, or rejected

Users log in via the company's existing SSO. An employee's manager relationship comes from the HR system.
```

---

## Why this prompt works for the demo

| Aspect | What it demonstrates |
|--------|---------------------|
| **Deliberately incomplete** | Doesn't mention tech stack, API design, or data model — Spec Kit fills these in guided by the constitution |
| **Two clear roles** | Employee vs. Manager shows RBAC emerging from the spec process |
| **Business rules** | Balance tracking, overlap prevention — shows how Spec Kit handles constraint reasoning |
| **External integrations** | SSO, HR system, notifications — shows how the constitution's security/architecture rules shape the spec |
| **Right size** | Complex enough to be interesting, small enough to walk through in a 20-minute demo |

## Suggested demo flow

1. **Show the constitution.md** — explain these are the enterprise guardrails
2. **Run `speckit.specify`** with the prompt above — show how a vague requirement gets structured
3. **Walk through the generated spec** — point out where constitution constraints surfaced (audit logs, RBAC, encryption, SSO)
4. **Run subsequent stages** (refine, detail, implement) — show progressive elaboration
5. **Highlight a violation** — e.g., remove the audit log requirement and show Spec Kit flagging it against the constitution
