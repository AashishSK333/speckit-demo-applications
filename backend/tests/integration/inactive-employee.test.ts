import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '../../src/infra/db/generated/index.js';
import { submitLeaveRequest, ValidationError } from '../../src/domain/leave/leave-request.service.js';

const prisma = new PrismaClient();
let inactiveUserId: string;
let leaveTypeId: string;

beforeAll(async () => {
  await prisma.$connect();
  const user = await prisma.user.create({
    data: { ssoSubject: 'test-inactive-emp', email: 'inactive@test.com', fullName: 'Inactive User', isActive: false },
  });
  const lt = await prisma.leaveType.findFirst({ where: { code: 'VACATION' } });
  inactiveUserId = user.id;
  leaveTypeId = lt?.id ?? '';
});

afterAll(async () => {
  await prisma.user.delete({ where: { id: inactiveUserId } });
  await prisma.$disconnect();
});

describe('Inactive employee guard', () => {
  it('rejects leave submission from inactive employee', async () => {
    await expect(
      submitLeaveRequest({
        prisma,
        employeeId: inactiveUserId,
        leaveTypeId,
        startDate: new Date('2026-10-01'),
        endDate: new Date('2026-10-05'),
        fiscalYearConfig: { fiscalYearStartMonth: 1, fiscalYearStartDay: 1 },
        ctx: { actorId: inactiveUserId, ipAddress: '127.0.0.1', traceId: 'trace-test' },
      }),
    ).rejects.toMatchObject({ code: 'EMPLOYEE_INACTIVE' });
  });
});
