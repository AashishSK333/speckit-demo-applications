import { useState } from 'react';
import { usePendingRequests } from '../../hooks/usePendingRequests.js';
import { ActionRequestModal } from '../../components/leave/ActionRequestModal.js';
import type { LeaveRequestWithEmployee } from '@leave-tracker/shared';

export function PendingRequests() {
  const { data, isLoading, fetchNextPage, hasNextPage } = usePendingRequests();
  const [selected, setSelected] = useState<LeaveRequestWithEmployee | null>(null);

  const requests: LeaveRequestWithEmployee[] = data?.pages.flatMap((p) => p.data) ?? [];

  if (isLoading) return <p>Loading pending requests...</p>;

  return (
    <main style={{ maxWidth: 960, margin: '0 auto', padding: 24 }}>
      <h1>Pending Leave Requests</h1>

      {requests.length === 0 ? (
        <p>No pending requests from your team.</p>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              {['Employee', 'Type', 'Dates', 'Days', 'Reason', 'Submitted', 'Action'].map((h) => (
                <th key={h} style={{ textAlign: 'left', padding: '8px 12px', borderBottom: '2px solid #e5e7eb' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {requests.map((r) => (
              <tr key={r.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                <td style={{ padding: '8px 12px' }}>{r.employee.fullName}</td>
                <td style={{ padding: '8px 12px' }}>{r.leaveType.label}</td>
                <td style={{ padding: '8px 12px' }}>{r.startDate} – {r.endDate}</td>
                <td style={{ padding: '8px 12px' }}>{r.calendarDays}</td>
                <td style={{ padding: '8px 12px' }}>{r.reason ?? '—'}</td>
                <td style={{ padding: '8px 12px' }}>{new Date(r.submittedAt).toLocaleDateString()}</td>
                <td style={{ padding: '8px 12px' }}>
                  <button onClick={() => setSelected(r)}>Review</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {hasNextPage && <button onClick={() => fetchNextPage()} style={{ marginTop: 12 }}>Load more</button>}

      {selected && (
        <ActionRequestModal
          requestId={selected.id}
          employeeName={selected.employee.fullName}
          leaveType={selected.leaveType.label}
          dateRange={`${selected.startDate} – ${selected.endDate}`}
          onClose={() => setSelected(null)}
        />
      )}
    </main>
  );
}
