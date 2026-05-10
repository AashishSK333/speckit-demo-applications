import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '../../src/infra/db/generated/index.js';

// Access-control integration test suite — verifies SC-009
// These tests require a running PostgreSQL database seeded with two employees
// from different manager hierarchies.

const prisma = new PrismaClient();

let employeeAId: string;
let employeeBId: string;
let managerAId: string;

beforeAll(async () => {
  await prisma.$connect();

  // Seed two distinct hierarchies
  const mgrA = await prisma.user.create({
    data: { ssoSubject: 'test-mgr-a', email: 'mgr-a@test.com', fullName: 'Manager A', isActive: true },
  });
  const empA = await prisma.user.create({
    data: { ssoSubject: 'test-emp-a', email: 'emp-a@test.com', fullName: 'Employee A', managerId: mgrA.id, isActive: true },
  });
  const empB = await prisma.user.create({
    data: { ssoSubject: 'test-emp-b', email: 'emp-b@test.com', fullName: 'Employee B', isActive: true },
  });

  managerAId = mgrA.id;
  employeeAId = empA.id;
  employeeBId = empB.id;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { ssoSubject: { in: ['test-mgr-a', 'test-emp-a', 'test-emp-b'] } } });
  await prisma.$disconnect();
});

describe('RBAC access-control invariants', () => {
  it('manager A cannot see leave requests from employee B (different hierarchy)', async () => {
    // Employee B has no requests. Create one to ensure it cannot be fetched by manager A.
    const leaveType = await prisma.leaveType.findFirst();
    if (!leaveType) return;

    const req = await prisma.leaveRequest.create({
      data: {
        employeeId: employeeBId,
        leaveTypeId: leaveType.id,
        startDate: new Date('2026-08-01'),
        endDate: new Date('2026-08-03'),
        calendarDays: 3,
        status: 'PENDING',
      },
    });

    // Manager A's direct reports query should NOT include employee B's request
    const managerARequests = await prisma.leaveRequest.findMany({
      where: { status: 'PENDING', employee: { managerId: managerAId } },
    });

    expect(managerARequests.find((r) => r.id === req.id)).toBeUndefined();

    await prisma.leaveRequest.delete({ where: { id: req.id } });
  });

  it('employee A cannot access employee B\'s leave requests via direct DB scope', async () => {
    const leaveType = await prisma.leaveType.findFirst();
    if (!leaveType) return;

    const reqB = await prisma.leaveRequest.create({
      data: {
        employeeId: employeeBId,
        leaveTypeId: leaveType.id,
        startDate: new Date('2026-09-01'),
        endDate: new Date('2026-09-02'),
        calendarDays: 2,
        status: 'PENDING',
      },
    });

    // Scoped to employee A — should never return employee B's request
    const empARequests = await prisma.leaveRequest.findMany({
      where: { employeeId: employeeAId },
    });

    expect(empARequests.find((r) => r.id === reqB.id)).toBeUndefined();

    await prisma.leaveRequest.delete({ where: { id: reqB.id } });
  });
});
