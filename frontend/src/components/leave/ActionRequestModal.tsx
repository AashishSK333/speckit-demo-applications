import { useState } from 'react';
import { useActionRequest } from '../../hooks/usePendingRequests.js';

interface Props {
  requestId: string;
  employeeName: string;
  leaveType: string;
  dateRange: string;
  onClose: () => void;
}

export function ActionRequestModal({ requestId, employeeName, leaveType, dateRange, onClose }: Props) {
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const mutation = useActionRequest();

  const handleAction = (action: 'approve' | 'reject') => {
    if (!comment.trim()) { setError('A comment is required.'); return; }
    setError(null);
    mutation.mutate(
      { requestId, action, comment },
      { onSuccess: onClose, onError: (e: Error) => setError(e.message) },
    );
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ background: 'white', padding: 24, borderRadius: 8, width: 480, maxWidth: '90vw' }}>
        <h3>Review Request</h3>
        <p><strong>{employeeName}</strong> — {leaveType} ({dateRange})</p>

        <label style={{ display: 'block', marginTop: 12 }}>
          Comment <span style={{ color: 'red' }}>*</span>
          <textarea
            rows={4}
            style={{ width: '100%', marginTop: 4 }}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={2000}
          />
        </label>

        {error && <p style={{ color: 'red', marginTop: 4 }}>{error}</p>}

        <div style={{ display: 'flex', gap: 8, marginTop: 16, justifyContent: 'flex-end' }}>
          <button onClick={onClose} disabled={mutation.isPending}>Cancel</button>
          <button onClick={() => handleAction('reject')} disabled={mutation.isPending} style={{ color: 'red' }}>
            Reject
          </button>
          <button onClick={() => handleAction('approve')} disabled={mutation.isPending} style={{ color: 'green' }}>
            Approve
          </button>
        </div>
      </div>
    </div>
  );
}
