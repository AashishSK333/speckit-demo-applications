import { PrismaClient } from '../db/generated/index.js';
import { getAllEmployees } from './hr-client.js';
import { logger } from '../../config/logger.js';

export async function syncUsers(prisma: PrismaClient): Promise<void> {
  try {
    const employees = await getAllEmployees();

    for (const emp of employees) {
      await prisma.user.upsert({
        where: { ssoSubject: emp.id },
        update: {
          email: emp.email,
          fullName: emp.fullName,
          department: emp.department,
          isActive: emp.isActive,
          hrSyncAt: new Date(),
        },
        create: {
          ssoSubject: emp.id,
          email: emp.email,
          fullName: emp.fullName,
          department: emp.department,
          isActive: emp.isActive,
          hrSyncAt: new Date(),
        },
      });
    }

    // Second pass: wire manager relationships (after all users exist)
    for (const emp of employees) {
      if (!emp.managerId) continue;

      const manager = await prisma.user.findUnique({ where: { ssoSubject: emp.managerId } });
      if (!manager) continue;

      await prisma.user.update({
        where: { ssoSubject: emp.id },
        data: { managerId: manager.id },
      });
    }

    logger.info({ count: employees.length }, 'HR sync complete');
  } catch (err) {
    logger.warn({ err }, 'HR sync failed — using cached user data');
  }
}

export function startHrSyncPoller(prisma: PrismaClient, intervalMs = 15 * 60 * 1000): NodeJS.Timeout {
  return setInterval(() => syncUsers(prisma), intervalMs);
}
