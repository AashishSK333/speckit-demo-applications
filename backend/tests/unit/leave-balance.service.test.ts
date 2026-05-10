import { describe, it, expect, vi } from 'vitest';
import { getBalances, getFiscalYear } from '../../src/domain/leave/leave-balance.service.js';
import type { PrismaClient } from '../../src/infra/db/generated/index.js';

const leaveTypeVacation = { id: 'lt-vac', code: 'VACATION', label: 'Vacation', defaultAnnualDays: 15 };

function makePrisma(approvedDays: number, pendingDays: number, configuredAllowance?: number) {
  return {
    leaveType: { findMany: vi.fn().mockResolvedValue([leaveTypeVacation]) },
    leaveBalance: {
      findMany: vi.fn().mockResolvedValue(
        configuredAllowance !== undefined
          ? [{ leaveTypeId: leaveTypeVacation.id, annualAllowance: configuredAllowance, leaveType: leaveTypeVacation }]
          : [],
      ),
    },
    leaveRequest: {
      aggregate: vi.fn()
        .mockResolvedValueOnce({ _sum: { calendarDays: approvedDays } })
        .mockResolvedValueOnce({ _sum: { calendarDays: pendingDays } }),
    },
  } as unknown as PrismaClient;
}

describe('LeaveBalanceService', () => {
  it('computes remaining balance correctly with approved and pending days', async () => {
    const balances = await getBalances(makePrisma(5, 3), 'emp-1', 2026);
    expect(balances[0]!.annualAllowance).toBe(15);
    expect(balances[0]!.daysApproved).toBe(5);
    expect(balances[0]!.daysPending).toBe(3);
    expect(balances[0]!.daysRemaining).toBe(7);
  });

  it('uses configured allowance over default when set', async () => {
    const balances = await getBalances(makePrisma(0, 0, 20), 'emp-1', 2026);
    expect(balances[0]!.annualAllowance).toBe(20);
    expect(balances[0]!.daysRemaining).toBe(20);
  });

  it('returns zero remaining when fully consumed', async () => {
    const balances = await getBalances(makePrisma(15, 0), 'emp-1', 2026);
    expect(balances[0]!.daysRemaining).toBe(0);
  });

  it('returns negative remaining when over-consumed (edge case)', async () => {
    const balances = await getBalances(makePrisma(16, 0), 'emp-1', 2026);
    expect(balances[0]!.daysRemaining).toBe(-1);
  });
});

describe('getFiscalYear', () => {
  it('returns current year when date is after fiscal year start', () => {
    expect(getFiscalYear(new Date('2026-06-01'), 1, 1)).toBe(2026);
  });

  it('returns previous year when date is before fiscal year start', () => {
    expect(getFiscalYear(new Date('2025-12-31'), 1, 1)).toBe(2025);
  });

  it('returns current year on the fiscal year start day', () => {
    expect(getFiscalYear(new Date('2026-01-01'), 1, 1)).toBe(2026);
  });
});
