import { beforeAll, afterAll, beforeEach } from 'vitest';
import { PrismaClient } from '../src/infra/db/generated/index.js';

export const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
});

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

// Roll back any data changes after each test
beforeEach(async () => {
  // In integration tests, use transactions. For unit tests this is a no-op.
});
