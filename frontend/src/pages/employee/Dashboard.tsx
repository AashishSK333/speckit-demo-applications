import { BalanceDashboard } from '../../components/leave/BalanceDashboard.js';
import { LeaveRequestForm } from '../../components/leave/LeaveRequestForm.js';
import { LeaveHistoryTable } from '../../components/leave/LeaveHistoryTable.js';

export function EmployeeDashboard() {
  return (
    <main style={{ maxWidth: 960, margin: '0 auto', padding: 24 }}>
      <h1>My Leave Dashboard</h1>
      <BalanceDashboard />
      <hr style={{ margin: '24px 0' }} />
      <LeaveRequestForm />
      <hr style={{ margin: '24px 0' }} />
      <LeaveHistoryTable />
    </main>
  );
}
