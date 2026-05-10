import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { buildApp } from '../../src/server.js';
import type { FastifyInstance } from 'fastify';

// Minimal prisma mock — enough for shape contract tests
const prismaMock = {
  user: { findUnique: vi.fn() },
  fiscalYearConfig: { findFirst: vi.fn().mockResolvedValue({ fiscalYearStartMonth: 1, fiscalYearStartDay: 1 }) },
  leaveRequest: {
    findMany: vi.fn().mockResolvedValue([]),
    findUnique: vi.fn().mockResolvedValue(null),
  },
  leaveType: { findUnique: vi.fn() },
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

describe('POST /v1/leave-requests — contract', () => {
  it('rejects request missing required fields with 400', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/v1/leave-requests',
      headers: { 'content-type': 'application/json' },
      payload: { reason: 'Holiday' }, // missing leaveTypeId, startDate, endDate
    });
    expect(res.statusCode).toBe(400);
  });

  it('rejects request with invalid date format with 400', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/v1/leave-requests',
      headers: { 'content-type': 'application/json' },
      payload: { leaveTypeId: 'not-a-uuid', startDate: 'not-a-date', endDate: 'not-a-date' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('accepts valid request body shape (401 because no session)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/v1/leave-requests',
      headers: { 'content-type': 'application/json' },
      payload: { leaveTypeId: '00000000-0000-0000-0000-000000000001', startDate: '2026-07-01', endDate: '2026-07-05' },
    });
    // 401 = request reached auth gate (schema was valid)
    expect([201, 401, 422]).toContain(res.statusCode);
  });
});

describe('GET /v1/leave-requests — contract', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await app.inject({ method: 'GET', url: '/v1/leave-requests' });
    expect(res.statusCode).toBe(401);
  });
});
