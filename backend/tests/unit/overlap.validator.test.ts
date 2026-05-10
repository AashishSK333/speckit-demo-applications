import { describe, it, expect, vi } from 'vitest';
import { checkOverlap } from '../../src/domain/leave/overlap.validator.js';
import type { PrismaClient } from '../../src/infra/db/generated/index.js';

function makePrisma(existing: { startDate: Date; endDate: Date } | null) {
  return {
    leaveRequest: {
      findFirst: vi.fn().mockResolvedValue(existing),
    },
  } as unknown as PrismaClient;
}

const d = (s: string) => new Date(s);

describe('OverlapValidator', () => {
  it('returns no overlap when no existing requests', async () => {
    const result = await checkOverlap({
      prisma: makePrisma(null),
      employeeId: 'emp-1',
      startDate: d('2026-06-01'),
      endDate: d('2026-06-05'),
    });
    expect(result.hasOverlap).toBe(false);
  });

  it('detects exact boundary overlap (same dates)', async () => {
    const result = await checkOverlap({
      prisma: makePrisma({ startDate: d('2026-06-01'), endDate: d('2026-06-05') }),
      employeeId: 'emp-1',
      startDate: d('2026-06-01'),
      endDate: d('2026-06-05'),
    });
    expect(result.hasOverlap).toBe(true);
    expect(result.conflictingDates?.start).toBe('2026-06-01');
  });

  it('detects partial overlap (new request starts mid-existing)', async () => {
    const result = await checkOverlap({
      prisma: makePrisma({ startDate: d('2026-06-01'), endDate: d('2026-06-10') }),
      employeeId: 'emp-1',
      startDate: d('2026-06-08'),
      endDate: d('2026-06-15'),
    });
    expect(result.hasOverlap).toBe(true);
  });

  it('returns no overlap for adjacent non-overlapping requests', async () => {
    const result = await checkOverlap({
      prisma: makePrisma(null),
      employeeId: 'emp-1',
      startDate: d('2026-06-11'),
      endDate: d('2026-06-15'),
    });
    expect(result.hasOverlap).toBe(false);
  });

  it('handles single-day request with no conflict', async () => {
    const result = await checkOverlap({
      prisma: makePrisma(null),
      employeeId: 'emp-1',
      startDate: d('2026-07-04'),
      endDate: d('2026-07-04'),
    });
    expect(result.hasOverlap).toBe(false);
  });
});
