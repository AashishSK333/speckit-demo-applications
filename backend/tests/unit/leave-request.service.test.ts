import { describe, it, expect, vi, beforeEach } from 'vitest';
import { approveLeaveRequest, rejectLeaveRequest, cancelLeaveRequest, ValidationError, ForbiddenError } from '../../src/domain/leave/leave-request.service.js';

const ctx = { actorId: 'mgr-1', ipAddress: '127.0.0.1', traceId: 'trace-test' };

const pendingRequest = {
  id: 'req-1',
  employeeId: 'emp-1',
  status: 'PENDING',
  startDate: new Date('2026-07-01'),
  endDate: new Date('2026-07-05'),
  leaveType: { id: 'lt-1', label: 'Vacation', code: 'VACATION', defaultAnnualDays: 15 },
  employee: {
    id: 'emp-1',
    email: 'emp@example.com',
    fullName: 'Test Employee',
    managerId: 'mgr-1',
    manager: { id: 'mgr-1', email: 'mgr@example.com', fullName: 'Test Manager' },
  },
};

function makePrisma(request: typeof pendingRequest | null = pendingRequest) {
  const updatedReq = { ...request, employee: request?.employee };
  return {
    leaveRequest: {
      findUnique: vi.fn().mockResolvedValue(request),
      update: vi.fn().mockResolvedValue(updatedReq),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({ managerId: 'mgr-1' }),
    },
    $transaction: vi.fn().mockImplementation(async (fn: any) => fn({
      leaveRequest: {
        update: vi.fn().mockResolvedValue(updatedReq),
      },
      $executeRaw: vi.fn().mockResolvedValue(1),
    })),
  } as any;
}

describe('approveLeaveRequest', () => {
  it('throws ValidationError when comment is empty', async () => {
    await expect(
      approveLeaveRequest({ prisma: makePrisma(), requestId: 'req-1', managerId: 'mgr-1', comment: '', ctx }),
    ).rejects.toMatchObject({ code: 'COMMENT_REQUIRED' });
  });

  it('throws ValidationError when request is not PENDING', async () => {
    const prisma = makePrisma({ ...pendingRequest, status: 'APPROVED' } as any);
    await expect(
      approveLeaveRequest({ prisma, requestId: 'req-1', managerId: 'mgr-1', comment: 'Approved', ctx }),
    ).rejects.toMatchObject({ code: 'INVALID_STATUS' });
  });

  it('throws ForbiddenError when not a direct report', async () => {
    const prisma = makePrisma();
    (prisma.user.findUnique as any).mockResolvedValue({ managerId: 'other-mgr' });
    await expect(
      approveLeaveRequest({ prisma, requestId: 'req-1', managerId: 'mgr-1', comment: 'ok', ctx }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('rejectLeaveRequest', () => {
  it('throws ValidationError when comment is empty', async () => {
    await expect(
      rejectLeaveRequest({ prisma: makePrisma(), requestId: 'req-1', managerId: 'mgr-1', comment: '', ctx }),
    ).rejects.toMatchObject({ code: 'COMMENT_REQUIRED' });
  });

  it('throws ValidationError when request is not PENDING', async () => {
    const prisma = makePrisma({ ...pendingRequest, status: 'REJECTED' } as any);
    await expect(
      rejectLeaveRequest({ prisma, requestId: 'req-1', managerId: 'mgr-1', comment: 'Rejected', ctx }),
    ).rejects.toMatchObject({ code: 'INVALID_STATUS' });
  });
});

describe('cancelLeaveRequest', () => {
  it('cancels a PENDING request successfully', async () => {
    const prisma = makePrisma();
    const result = await cancelLeaveRequest({ prisma, requestId: 'req-1', employeeId: 'emp-1', ctx });
    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it('throws ValidationError when status is APPROVED', async () => {
    const prisma = makePrisma({ ...pendingRequest, status: 'APPROVED' } as any);
    await expect(
      cancelLeaveRequest({ prisma, requestId: 'req-1', employeeId: 'emp-1', ctx }),
    ).rejects.toMatchObject({ code: 'INVALID_STATUS' });
  });

  it('throws ValidationError when status is REJECTED', async () => {
    const prisma = makePrisma({ ...pendingRequest, status: 'REJECTED' } as any);
    await expect(
      cancelLeaveRequest({ prisma, requestId: 'req-1', employeeId: 'emp-1', ctx }),
    ).rejects.toMatchObject({ code: 'INVALID_STATUS' });
  });

  it('throws ForbiddenError when employee is not the owner', async () => {
    await expect(
      cancelLeaveRequest({ prisma: makePrisma(), requestId: 'req-1', employeeId: 'other-emp', ctx }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

// T090 — fiscal year boundary tests (must be written before T078 implementation wiring)
describe('submitLeaveRequest — fiscal year boundary', () => {
  it('rejects requests spanning fiscal year boundary', async () => {
    const { submitLeaveRequest } = await import('../../src/domain/leave/leave-request.service.js');
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue({ id: 'emp-1', isActive: true, email: 'e@e.com', fullName: 'E', managerId: 'mgr-1', manager: null }) },
      leaveRequest: { findFirst: vi.fn().mockResolvedValue(null), aggregate: vi.fn().mockResolvedValue({ _sum: { calendarDays: 0 } }), create: vi.fn() },
      leaveType: { findMany: vi.fn().mockResolvedValue([{ id: 'lt-1', code: 'VACATION', label: 'Vacation', defaultAnnualDays: 15 }]) },
      leaveBalance: { findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn(),
    } as any;
    await expect(
      submitLeaveRequest({
        prisma,
        employeeId: 'emp-1',
        leaveTypeId: 'lt-1',
        startDate: new Date('2025-12-28'),
        endDate: new Date('2026-01-04'),
        fiscalYearConfig: { fiscalYearStartMonth: 1, fiscalYearStartDay: 1 },
        ctx,
      }),
    ).rejects.toMatchObject({ code: 'FISCAL_YEAR_BOUNDARY' });
  });

  it('allows request within same fiscal year', async () => {
    const { submitLeaveRequest } = await import('../../src/domain/leave/leave-request.service.js');
    const created = { id: 'req-new', startDate: new Date('2026-06-01'), endDate: new Date('2026-06-05'), leaveType: { label: 'Vacation' }, employee: { email: 'e@e.com', fullName: 'E', manager: null } };
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue({ id: 'emp-1', isActive: true, email: 'e@e.com', fullName: 'E', managerId: null, manager: null }) },
      leaveRequest: { findFirst: vi.fn().mockResolvedValue(null), aggregate: vi.fn().mockResolvedValue({ _sum: { calendarDays: 0 } }) },
      leaveType: { findMany: vi.fn().mockResolvedValue([{ id: 'lt-1', code: 'VACATION', label: 'Vacation', defaultAnnualDays: 15 }]) },
      leaveBalance: { findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn().mockResolvedValue(created),
    } as any;
    const result = await submitLeaveRequest({
      prisma,
      employeeId: 'emp-1',
      leaveTypeId: 'lt-1',
      startDate: new Date('2026-06-01'),
      endDate: new Date('2026-06-05'),
      fiscalYearConfig: { fiscalYearStartMonth: 1, fiscalYearStartDay: 1 },
      ctx,
    });
    expect(result.id).toBe('req-new');
  });

  it('rejects when employee is inactive', async () => {
    const { submitLeaveRequest } = await import('../../src/domain/leave/leave-request.service.js');
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue({ id: 'emp-1', isActive: false }) },
    } as any;
    await expect(
      submitLeaveRequest({
        prisma,
        employeeId: 'emp-1',
        leaveTypeId: 'lt-1',
        startDate: new Date('2026-06-01'),
        endDate: new Date('2026-06-05'),
        fiscalYearConfig: { fiscalYearStartMonth: 1, fiscalYearStartDay: 1 },
        ctx,
      }),
    ).rejects.toMatchObject({ code: 'EMPLOYEE_INACTIVE' });
  });
});
