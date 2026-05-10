import { useQuery } from '@tanstack/react-query';
import type { LeaveBalance } from '@leave-tracker/shared';

async function fetchBalances(fiscalYear?: number): Promise<{ fiscalYear: number; data: LeaveBalance[] }> {
  const url = new URL('/v1/leave-balances', window.location.origin);
  if (fiscalYear) url.searchParams.set('fiscalYear', String(fiscalYear));
  const res = await fetch(url.toString(), { credentials: 'include' });
  if (!res.ok) throw new Error('Failed to fetch balances');
  return res.json();
}

export function useLeaveBalance(fiscalYear?: number) {
  return useQuery({
    queryKey: ['leave-balances', fiscalYear],
    queryFn: () => fetchBalances(fiscalYear),
  });
}
