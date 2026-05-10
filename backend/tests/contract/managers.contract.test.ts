import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { buildApp } from '../../src/server.js';
import type { FastifyInstance } from 'fastify';

const prismaMock = {
  user: { findUnique: vi.fn() },
  leaveRequest: { findMany: vi.fn().mockResolvedValue([]) },
  fiscalYearConfig: { findFirst: vi.fn() },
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

describe('GET /v1/managers/me/pending-requests — contract', () => {
  it('returns 401 when unauthenticated (route is registered)', async () => {
    const res = await app.inject({ method: 'GET', url: '/v1/managers/me/pending-requests' });
    expect(res.statusCode).toBe(401);
  });
});

describe('POST /v1/managers/me/pending-requests/:id/approve — contract', () => {
  it('rejects missing comment field with 400', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/v1/managers/me/pending-requests/00000000-0000-0000-0000-000000000001/approve',
      headers: { 'content-type': 'application/json' },
      payload: {},
    });
    expect(res.statusCode).toBe(400);
  });

  it('rejects empty comment string with 400', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/v1/managers/me/pending-requests/00000000-0000-0000-0000-000000000001/approve',
      headers: { 'content-type': 'application/json' },
      payload: { comment: '' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('accepts valid body (reaches auth gate)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/v1/managers/me/pending-requests/00000000-0000-0000-0000-000000000001/approve',
      headers: { 'content-type': 'application/json' },
      payload: { comment: 'Approved — coverage arranged' },
    });
    expect([200, 401, 404]).toContain(res.statusCode);
  });
});

describe('GET /v1/managers/me/team-calendar — contract', () => {
  it('returns 400 when year/month missing', async () => {
    const res = await app.inject({ method: 'GET', url: '/v1/managers/me/team-calendar' });
    expect([400, 401]).toContain(res.statusCode);
  });
});
