import CircuitBreaker from 'opossum';
import { config } from '../../config/index.js';
import { logger } from '../../config/logger.js';

export interface HrEmployee {
  id: string;
  email: string;
  fullName: string;
  department: string | null;
  managerId: string | null;
  isActive: boolean;
}

interface HrEmployeeList {
  data: HrEmployee[];
  nextCursor: string | null;
}

async function fetchEmployees(cursor?: string, updatedSince?: Date): Promise<HrEmployeeList> {
  const url = new URL(`${config.hrSystem.baseUrl}/employees`);
  if (cursor) url.searchParams.set('cursor', cursor);
  if (updatedSince) url.searchParams.set('updatedSince', updatedSince.toISOString());
  url.searchParams.set('limit', '100');

  const res = await fetch(url.toString(), {
    headers: { 'X-Api-Key': config.hrSystem.apiKey },
  });

  if (!res.ok) throw new Error(`HR system returned ${res.status}`);
  return res.json() as Promise<HrEmployeeList>;
}

async function fetchAllEmployees(updatedSince?: Date): Promise<HrEmployee[]> {
  const all: HrEmployee[] = [];
  let cursor: string | undefined;

  do {
    const page = await fetchEmployees(cursor, updatedSince);
    all.push(...page.data);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);

  return all;
}

const breaker = new CircuitBreaker(fetchAllEmployees, {
  timeout: 10000,
  errorThresholdPercentage: 50,
  resetTimeout: 60000,
});

breaker.on('open', () => logger.warn('HR system circuit breaker OPEN'));
breaker.on('halfOpen', () => logger.info('HR system circuit breaker HALF-OPEN'));
breaker.on('close', () => logger.info('HR system circuit breaker CLOSED'));

export async function getAllEmployees(updatedSince?: Date): Promise<HrEmployee[]> {
  return breaker.fire(updatedSince);
}
