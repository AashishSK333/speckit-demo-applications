import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLeaveHistory } from '../../hooks/useLeaveHistory.js';
import { cancelLeaveRequest } from '../../services/leaveRequests.js';
import type { LeaveRequest } from '@leave-tracker/shared';

const STATUS_COLORS: Record<string, string> = {
  PENDING: '#f59e0b',
  APPROVED: '#10b981',
  REJECTED: '#ef4444',
  CANCELLED: '#6b7280',
};

export function LeaveHistoryTable() {
  const queryClient = useQueryClient();
  const { data, isLoading, fetchNextPage, hasNextPage } = useLeaveHistory();

  const cancelMutation = useMutation({
    mutationFn: cancelLeaveRequest,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leave-history'] });
      queryClient.invalidateQueries({ queryKey: ['leave-balances'] });
    },
  });

  if (isLoading) return <p>Loading history...</p>;

  const requests: LeaveRequest[] = data?.pages.flatMap((p) => p.data) ?? [];

  if (requests.length === 0) return <p>No leave requests found.</p>;

  return (
    <section>
      <h2>Leave History</h2>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            {['Type', 'Dates', 'Days', 'Status', 'Comment', 'Actions'].map((h) => (
              <th key={h} style={{ textAlign: 'left', padding: '8px 12px', borderBottom: '2px solid #e5e7eb' }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {requests.map((r) => (
            <tr key={r.id}>
              <td style={{ padding: '8px 12px' }}>{r.leaveType.label}</td>
              <td style={{ padding: '8px 12px' }}>{r.startDate} – {r.endDate}</td>
              <td style={{ padding: '8px 12px' }}>{r.calendarDays}</td>
              <td style={{ padding: '8px 12px' }}>
                <span style={{ color: STATUS_COLORS[r.status], fontWeight: 600 }}>{r.status}</span>
              </td>
              <td style={{ padding: '8px 12px' }}>{r.managerComment ?? '—'}</td>
              <td style={{ padding: '8px 12px' }}>
                {r.status === 'PENDING' && (
                  <button
                    onClick={() => cancelMutation.mutate(r.id)}
                    disabled={cancelMutation.isPending}
                    style={{ color: 'red' }}
                  >
                    Cancel
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {hasNextPage && (
        <button onClick={() => fetchNextPage()} style={{ marginTop: 12 }}>Load more</button>
      )}
    </section>
  );
}
