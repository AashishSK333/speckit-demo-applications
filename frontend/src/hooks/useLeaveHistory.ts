import { useInfiniteQuery } from '@tanstack/react-query';
import { fetchLeaveHistory } from '../services/leaveRequests.js';

export function useLeaveHistory(status?: string) {
  return useInfiniteQuery({
    queryKey: ['leave-history', status],
    queryFn: ({ pageParam }) => fetchLeaveHistory(pageParam as string | undefined, status),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.pagination.hasMore ? last.pagination.nextCursor ?? undefined : undefined,
  });
}
