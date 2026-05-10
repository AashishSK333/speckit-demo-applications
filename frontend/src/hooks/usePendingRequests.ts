import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { LeaveRequestWithEmployee } from '@leave-tracker/shared';

async function fetchPendingRequests(cursor?: string): Promise<{ data: LeaveRequestWithEmployee[]; pagination: any }> {
  const url = new URL('/v1/managers/me/pending-requests', window.location.origin);
  if (cursor) url.searchParams.set('cursor', cursor);
  const res = await fetch(url.toString(), { credentials: 'include' });
  if (!res.ok) throw new Error('Failed to fetch pending requests');
  return res.json();
}

async function actionRequest(requestId: string, action: 'approve' | 'reject', comment: string) {
  const res = await fetch(`/v1/managers/me/pending-requests/${requestId}/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ comment }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.message ?? `Failed to ${action} request`);
  }
  return res.json();
}

export function usePendingRequests() {
  return useInfiniteQuery({
    queryKey: ['pending-requests'],
    queryFn: ({ pageParam }) => fetchPendingRequests(pageParam as string | undefined),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.pagination.hasMore ? last.pagination.nextCursor ?? undefined : undefined,
  });
}

export function useActionRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, action, comment }: { requestId: string; action: 'approve' | 'reject'; comment: string }) =>
      actionRequest(requestId, action, comment),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pending-requests'] });
    },
  });
}
