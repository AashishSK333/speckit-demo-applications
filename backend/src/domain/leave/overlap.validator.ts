import { PrismaClient } from '../../infra/db/generated/index.js';

export interface OverlapCheckArgs {
  prisma: PrismaClient;
  employeeId: string;
  startDate: Date;
  endDate: Date;
  excludeRequestId?: string;
}

export interface OverlapResult {
  hasOverlap: boolean;
  conflictingDates?: { start: string; end: string };
}

export async function checkOverlap(args: OverlapCheckArgs): Promise<OverlapResult> {
  const { prisma, employeeId, startDate, endDate, excludeRequestId } = args;

  const conflict = await prisma.leaveRequest.findFirst({
    where: {
      employeeId,
      status: { in: ['PENDING', 'APPROVED'] },
      ...(excludeRequestId ? { id: { not: excludeRequestId } } : {}),
      // Overlap: existing.start <= new.end AND existing.end >= new.start
      startDate: { lte: endDate },
      endDate: { gte: startDate },
    },
    select: { startDate: true, endDate: true },
  });

  if (!conflict) return { hasOverlap: false };

  return {
    hasOverlap: true,
    conflictingDates: {
      start: conflict.startDate.toISOString().split('T')[0]!,
      end: conflict.endDate.toISOString().split('T')[0]!,
    },
  };
}
