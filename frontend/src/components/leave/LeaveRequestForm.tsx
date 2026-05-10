import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { submitLeaveRequest } from '../../services/leaveRequests.js';

async function fetchLeaveTypes() {
  const res = await fetch('/v1/leave-types');
  if (!res.ok) throw new Error('Failed to fetch leave types');
  const json = await res.json();
  return json.data as Array<{ id: string; code: string; label: string }>;
}

export function LeaveRequestForm() {
  const queryClient = useQueryClient();
  const { data: leaveTypes = [] } = useQuery({ queryKey: ['leave-types'], queryFn: fetchLeaveTypes });

  const [form, setForm] = useState({ leaveTypeId: '', startDate: '', endDate: '', reason: '' });
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const mutation = useMutation({
    mutationFn: submitLeaveRequest,
    onSuccess: () => {
      setSuccess(true);
      setError(null);
      setForm({ leaveTypeId: '', startDate: '', endDate: '', reason: '' });
      queryClient.invalidateQueries({ queryKey: ['leave-history'] });
      queryClient.invalidateQueries({ queryKey: ['leave-balances'] });
    },
    onError: (err: Error) => {
      setError(err.message);
      setSuccess(false);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    mutation.mutate(form);
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 480 }}>
      <h2>Request Leave</h2>

      {error && <p style={{ color: 'red' }}>{error}</p>}
      {success && <p style={{ color: 'green' }}>Leave request submitted successfully.</p>}

      <label>
        Leave Type
        <select
          required
          value={form.leaveTypeId}
          onChange={(e) => setForm((f) => ({ ...f, leaveTypeId: e.target.value }))}
        >
          <option value="">Select type...</option>
          {leaveTypes.map((lt) => (
            <option key={lt.id} value={lt.id}>{lt.label}</option>
          ))}
        </select>
      </label>

      <label>
        Start Date
        <input
          type="date"
          required
          value={form.startDate}
          onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
        />
      </label>

      <label>
        End Date
        <input
          type="date"
          required
          value={form.endDate}
          min={form.startDate}
          onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
        />
      </label>

      <label>
        Reason (optional)
        <textarea
          rows={3}
          maxLength={1000}
          value={form.reason}
          onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
        />
      </label>

      <button type="submit" disabled={mutation.isPending}>
        {mutation.isPending ? 'Submitting...' : 'Submit Request'}
      </button>
    </form>
  );
}
