import { useLeaveBalance } from '../../hooks/useLeaveBalance.js';

export function BalanceDashboard() {
  const { data, isLoading, error } = useLeaveBalance();

  if (isLoading) return <p>Loading balances...</p>;
  if (error) return <p style={{ color: 'red' }}>Failed to load balances.</p>;

  return (
    <section>
      <h2>Leave Balances — {data?.fiscalYear}</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12 }}>
        {data?.data.map((b) => (
          <div key={b.leaveType.id} style={{ border: '1px solid #ccc', borderRadius: 8, padding: 12 }}>
            <strong>{b.leaveType.label}</strong>
            <p>Allowance: {b.annualAllowance}d</p>
            <p>Approved: {b.daysApproved}d</p>
            <p>Pending: {b.daysPending}d</p>
            <p><strong>Remaining: {b.daysRemaining}d</strong></p>
          </div>
        ))}
      </div>
    </section>
  );
}
