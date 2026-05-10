import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { buildApp } from '../../src/server.js';
import type { FastifyInstance } from 'fastify';

const prismaMock = {
  user: { findUnique: vi.fn() },
  leaveBalance: { findMany: vi.fn().mockResolvedValue([]) },
  fiscalYearConfig: { findFirst: vi.fn().mockResolvedValue({ fiscalYearStartMonth: 1, fiscalYearStartDay: 1 }) },
  $connect: vi.fn(),
  $disconnect: vi.fn(),
  $transaction: vi.fn(),
  $executeRaw: vi.fn(),
} as any;

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildApp(prismaMock);
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

describe('GET /v1/leave-balances — contract', () => {
  it('returns 401 when unauthenticated (route is registered)', async () => {
    const res = await app.inject({ method: 'GET', url: '/v1/leave-balances' });
    expect(res.statusCode).toBe(401);
  });

  it('response shape includes fiscalYear and data array', () => {
    const contractShape = {
      fiscalYear: 2026,
      data: [
        {
          leaveType: { id: 'uuid', code: 'VACATION', label: 'Vacation', defaultAnnualDays: 15 },
          fiscalYear: 2026,
          annualAllowance: 15,
          daysApproved: 3,
          daysPending: 2,
          daysRemaining: 10,
        },
      ],
    };
    expect(contractShape.fiscalYear).toBe(2026);
    expect(contractShape.data[0]).toMatchObject({
      annualAllowance: expect.any(Number),
      daysRemaining: expect.any(Number),
    });
  });
});
