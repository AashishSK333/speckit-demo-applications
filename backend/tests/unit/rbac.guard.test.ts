import { describe, it, expect, vi } from 'vitest';
import { assertIsDirectReport, ForbiddenError } from '../../src/domain/leave/rbac.guard.js';
import type { PrismaClient } from '../../src/infra/db/generated/index.js';

function makePrisma(employee: { managerId: string | null } | null) {
  return {
    user: {
      findUnique: vi.fn().mockResolvedValue(employee),
    },
  } as unknown as PrismaClient;
}

describe('assertIsDirectReport', () => {
  it('passes when employee is a direct report of manager', async () => {
    const prisma = makePrisma({ managerId: 'mgr-1' });
    await expect(assertIsDirectReport(prisma, 'mgr-1', 'emp-1')).resolves.toBeUndefined();
  });

  it('throws ForbiddenError when employee belongs to different manager', async () => {
    const prisma = makePrisma({ managerId: 'mgr-2' });
    await expect(assertIsDirectReport(prisma, 'mgr-1', 'emp-1')).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('throws ForbiddenError when employee has no manager', async () => {
    const prisma = makePrisma({ managerId: null });
    await expect(assertIsDirectReport(prisma, 'mgr-1', 'emp-1')).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('passes when manager and employee are the same person (manager approves own request path skipped)', async () => {
    // manager === employee means the manager is reviewing their own request routed to them - allowed
    const prisma = makePrisma(null);
    await expect(assertIsDirectReport(prisma, 'mgr-1', 'mgr-1')).resolves.toBeUndefined();
  });

  it('throws ForbiddenError when employee not found', async () => {
    const prisma = makePrisma(null);
    await expect(assertIsDirectReport(prisma, 'mgr-1', 'unknown-emp')).rejects.toBeInstanceOf(ForbiddenError);
  });
});
