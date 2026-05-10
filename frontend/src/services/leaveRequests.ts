import type { LeaveRequest, PaginatedResponse } from '@leave-tracker/shared';

export interface SubmitLeaveRequestPayload {
  leaveTypeId: string;
  startDate: string;
  endDate: string;
  reason?: string;
}

export async function submitLeaveRequest(payload: SubmitLeaveRequestPayload): Promise<LeaveRequest> {
  const res = await fetch('/v1/leave-requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.message ?? 'Failed to submit leave request');
  }
  return res.json();
}

export async function fetchLeaveHistory(cursor?: string, status?: string): Promise<PaginatedResponse<LeaveRequest>> {
  const url = new URL('/v1/leave-requests', window.location.origin);
  if (cursor) url.searchParams.set('cursor', cursor);
  if (status) url.searchParams.set('status', status);
  const res = await fetch(url.toString(), { credentials: 'include' });
  if (!res.ok) throw new Error('Failed to fetch leave history');
  return res.json();
}

export async function cancelLeaveRequest(requestId: string): Promise<LeaveRequest> {
  const res = await fetch(`/v1/leave-requests/${requestId}/cancel`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.message ?? 'Failed to cancel request');
  }
  return res.json();
}
