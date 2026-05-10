-- Partial unique index enforcing at the DB layer that no two PENDING or APPROVED
-- leave requests for the same employee can overlap on (start_date, end_date).
-- The application-layer checkOverlap() is the first guard; this index is the safety net.

CREATE UNIQUE INDEX IF NOT EXISTS idx_leave_requests_no_overlap
  ON leave_requests (employee_id, start_date, end_date)
  WHERE status IN ('PENDING', 'APPROVED');
