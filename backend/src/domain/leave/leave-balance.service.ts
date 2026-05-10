import { PrismaClient } from '../../infra/db/generated/index.js';
import type { LeaveBalance } from '@leave-tracker/shared';

export function getFiscalYear(date: Date, startMonth: number, startDay: number): number {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const year = date.getFullYear();
  if (month > startMonth || (month === startMonth && day >= startDay)) {
    return year;
  }
  return year - 1;
}

export async function getBalances(
  prisma: PrismaClient,
  employeeId: string,
  fiscalYear: number,
): Promise<LeaveBalance[]> {
  const leaveTypes = await prisma.leaveType.findMany();
  const configs = await prisma.leaveBalance.findMany({
    where: { employeeId, fiscalYear },
    include: { leaveType: true },
  });

  return Promise.all(
    leaveTypes.map(async (lt) => {
      const cfg = configs.find((c) => c.leaveTypeId === lt.id);
      const annualAllowance = cfg?.annualAllowance ?? lt.defaultAnnualDays;

      const [approvedSum, pendingSum] = await Promise.all([
        prisma.leaveRequest.aggregate({
          where: { employeeId, leaveTypeId: lt.id, status: 'APPROVED' },
          _sum: { calendarDays: true },
        }),
        prisma.leaveRequest.aggregate({
          where: { employeeId, leaveTypeId: lt.id, status: 'PENDING' },
          _sum: { calendarDays: true },
        }),
      ]);

      const daysApproved = approvedSum._sum.calendarDays ?? 0;
      const daysPending = pendingSum._sum.calendarDays ?? 0;

      return {
        leaveType: { id: lt.id, code: lt.code as any, label: lt.label, defaultAnnualDays: lt.defaultAnnualDays },
        fiscalYear,
        annualAllowance,
        daysApproved,
        daysPending,
        daysRemaining: annualAllowance - daysApproved - daysPending,
      };
    }),
  );
}

export async function getRemainingBalance(
  prisma: PrismaClient,
  employeeId: string,
  leaveTypeId: string,
  fiscalYear: number,
): Promise<number> {
  const balances = await getBalances(prisma, employeeId, fiscalYear);
  const match = balances.find((b) => b.leaveType.id === leaveTypeId);
  return match?.daysRemaining ?? 0;
}
