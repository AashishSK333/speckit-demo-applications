import { PrismaClient } from '../../infra/db/generated/index.js';

export class ForbiddenError extends Error {
  constructor(message = 'Access denied') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

export async function assertIsDirectReport(
  prisma: PrismaClient,
  managerId: string,
  employeeId: string,
): Promise<void> {
  if (managerId === employeeId) return;

  const employee = await prisma.user.findUnique({
    where: { id: employeeId },
    select: { managerId: true },
  });

  if (!employee || employee.managerId !== managerId) {
    throw new ForbiddenError('You can only action requests from your direct reports');
  }
}
