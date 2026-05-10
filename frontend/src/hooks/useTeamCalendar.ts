import { useQuery } from '@tanstack/react-query';
import type { TeamCalendarResponse } from '@leave-tracker/shared';

async function fetchTeamCalendar(year: number, month: number): Promise<TeamCalendarResponse> {
  const url = new URL('/v1/managers/me/team-calendar', window.location.origin);
  url.searchParams.set('year', String(year));
  url.searchParams.set('month', String(month));
  const res = await fetch(url.toString(), { credentials: 'include' });
  if (!res.ok) throw new Error('Failed to fetch team calendar');
  return res.json();
}

export function useTeamCalendar(year: number, month: number) {
  return useQuery({
    queryKey: ['team-calendar', year, month],
    queryFn: () => fetchTeamCalendar(year, month),
  });
}
