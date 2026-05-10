import { PrismaClient } from '../../infra/db/generated/index.js';
import { checkOverlap } from './overlap.validator.js';
import { getRemainingBalance, getFiscalYear } from './leave-balance.service.js';
import { assertIsDirectReport, ForbiddenError } from './rbac.guard.js';
import { writeAuditEvent } from '../audit/audit.service.js';
import { enqueueNotification } from '../notification/notification.service.js';

export { ForbiddenError };

export class ValidationError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = 'ValidationError';
  }
}

interface RequestContext {
  actorId: string;
  ipAddress: string;
  traceId: string;
}

interface SubmitArgs {
  prisma: PrismaClient;
  employeeId: string;
  leaveTypeId: string;
  startDate: Date;
  endDate: Date;
  reason?: string;
  fiscalYearConfig: { fiscalYearStartMonth: number; fiscalYearStartDay: number };
  ctx: RequestContext;
}

interface ActionArgs {
  prisma: PrismaClient;
  requestId: string;
  managerId: string;
  comment: string;
  ctx: RequestContext;
}

interface CancelArgs {
  prisma: PrismaClient;
  requestId: string;
  employeeId: string;
  ctx: RequestContext;
}

export async function submitLeaveRequest(args: SubmitArgs) {
  const { prisma, employeeId, leaveTypeId, startDate, endDate, reason, fiscalYearConfig, ctx } = args;

  // Guard: inactive employee
  const employee = await prisma.user.findUnique({
    where: { id: employeeId },
    include: { manager: true },
  });
  if (!employee) throw new ValidationError('Employee not found', 'EMPLOYEE_NOT_FOUND');
  if (!employee.isActive) throw new ValidationError('Inactive employees cannot submit leave requests', 'EMPLOYEE_INACTIVE');

  // Guard: valid date range
  if (endDate < startDate) throw new ValidationError('End date must be on or after start date', 'INVALID_DATE_RANGE');

  const calendarDays = Math.round((endDate.getTime() - startDate.getTime()) / 86400000) + 1;
  if (calendarDays > 365) throw new ValidationError('Leave request cannot exceed 365 calendar days', 'DURATION_TOO_LONG');

  // Guard: fiscal year boundary
  const { fiscalYearStartMonth, fiscalYearStartDay } = fiscalYearConfig;
  const startFY = getFiscalYear(startDate, fiscalYearStartMonth, fiscalYearStartDay);
  const endFY = getFiscalYear(endDate, fiscalYearStartMonth, fiscalYearStartDay);
  if (startFY !== endFY) {
    throw new ValidationError(
      'Leave request spans a fiscal year boundary. Please submit two separate requests.',
      'FISCAL_YEAR_BOUNDARY',
    );
  }

  // Guard: overlap
  const overlap = await checkOverlap({ prisma, employeeId, startDate, endDate });
  if (overlap.hasOverlap) {
    throw new ValidationError(
      `This request overlaps with an existing request (${overlap.conflictingDates?.start} – ${overlap.conflictingDates?.end})`,
      'OVERLAP',
    );
  }

  // Guard: balance
  const remaining = await getRemainingBalance(prisma, employeeId, leaveTypeId, startFY);
  if (remaining < calendarDays) {
    throw new ValidationError(
      `Insufficient balance. You have ${remaining} day(s) remaining for this leave type.`,
      'INSUFFICIENT_BALANCE',
    );
  }

  // Create request + write audit event in one transaction
  const request = await prisma.$transaction(async (tx) => {
    const req = await tx.leaveRequest.create({
      data: { employeeId, leaveTypeId, startDate, endDate, calendarDays, reason, status: 'PENDING' },
      include: { leaveType: true, employee: true },
    });

    await writeAuditEvent({
      prisma: tx as unknown as PrismaClient,
      entityType: 'LEAVE_REQUEST',
      entityId: req.id,
      oldState: null,
      newState: 'PENDING',
      actorUserId: ctx.actorId,
      ipAddress: ctx.ipAddress,
      traceId: ctx.traceId,
    });

    return req;
  });

  // Enqueue manager notification (outside transaction — idempotent)
  if (employee.manager) {
    await enqueueNotification({
      event: 'LEAVE_SUBMITTED',
      requestId: request.id,
      employeeEmail: employee.email,
      employeeName: employee.fullName,
      managerEmail: employee.manager.email,
      managerName: employee.manager.fullName,
      leaveType: request.leaveType.label,
      startDate: startDate.toISOString().split('T')[0]!,
      endDate: endDate.toISOString().split('T')[0]!,
    });
  }

  return request;
}

export async function approveLeaveRequest(args: ActionArgs) {
  const { prisma, requestId, managerId, comment, ctx } = args;

  if (!comment.trim()) throw new ValidationError('A comment is required to approve a request', 'COMMENT_REQUIRED');

  const request = await prisma.leaveRequest.findUnique({
    where: { id: requestId },
    include: { employee: { include: { manager: true } }, leaveType: true },
  });
  if (!request) throw new ValidationError('Request not found', 'NOT_FOUND');
  if (request.status !== 'PENDING') throw new ValidationError('Only pending requests can be approved', 'INVALID_STATUS');

  await assertIsDirectReport(prisma, managerId, request.employeeId);

  const updated = await prisma.$transaction(async (tx) => {
    const req = await tx.leaveRequest.update({
      where: { id: requestId },
      data: { status: 'APPROVED', managerComment: comment, actionedById: managerId, actionedAt: new Date() },
      include: { leaveType: true, employee: true },
    });

    await writeAuditEvent({
      prisma: tx as unknown as PrismaClient,
      entityType: 'LEAVE_REQUEST',
      entityId: req.id,
      oldState: 'PENDING',
      newState: 'APPROVED',
      actorUserId: ctx.actorId,
      ipAddress: ctx.ipAddress,
      traceId: ctx.traceId,
    });

    return req;
  });

  await enqueueNotification({
    event: 'LEAVE_APPROVED',
    requestId: updated.id,
    employeeEmail: updated.employee.email,
    employeeName: updated.employee.fullName,
    managerEmail: request.employee.manager?.email ?? '',
    managerName: request.employee.manager?.fullName ?? '',
    leaveType: updated.leaveType.label,
    startDate: updated.startDate.toISOString().split('T')[0]!,
    endDate: updated.endDate.toISOString().split('T')[0]!,
    managerComment: comment,
  });

  return updated;
}

export async function rejectLeaveRequest(args: ActionArgs) {
  const { prisma, requestId, managerId, comment, ctx } = args;

  if (!comment.trim()) throw new ValidationError('A comment is required to reject a request', 'COMMENT_REQUIRED');

  const request = await prisma.leaveRequest.findUnique({
    where: { id: requestId },
    include: { employee: { include: { manager: true } }, leaveType: true },
  });
  if (!request) throw new ValidationError('Request not found', 'NOT_FOUND');
  if (request.status !== 'PENDING') throw new ValidationError('Only pending requests can be rejected', 'INVALID_STATUS');

  await assertIsDirectReport(prisma, managerId, request.employeeId);

  const updated = await prisma.$transaction(async (tx) => {
    const req = await tx.leaveRequest.update({
      where: { id: requestId },
      data: { status: 'REJECTED', managerComment: comment, actionedById: managerId, actionedAt: new Date() },
      include: { leaveType: true, employee: true },
    });

    await writeAuditEvent({
      prisma: tx as unknown as PrismaClient,
      entityType: 'LEAVE_REQUEST',
      entityId: req.id,
      oldState: 'PENDING',
      newState: 'REJECTED',
      actorUserId: ctx.actorId,
      ipAddress: ctx.ipAddress,
      traceId: ctx.traceId,
    });

    return req;
  });

  await enqueueNotification({
    event: 'LEAVE_REJECTED',
    requestId: updated.id,
    employeeEmail: updated.employee.email,
    employeeName: updated.employee.fullName,
    managerEmail: request.employee.manager?.email ?? '',
    managerName: request.employee.manager?.fullName ?? '',
    leaveType: updated.leaveType.label,
    startDate: updated.startDate.toISOString().split('T')[0]!,
    endDate: updated.endDate.toISOString().split('T')[0]!,
    managerComment: comment,
  });

  return updated;
}

export async function cancelLeaveRequest(args: CancelArgs) {
  const { prisma, requestId, employeeId, ctx } = args;

  const request = await prisma.leaveRequest.findUnique({
    where: { id: requestId },
    include: { employee: { include: { manager: true } }, leaveType: true },
  });
  if (!request) throw new ValidationError('Request not found', 'NOT_FOUND');
  if (request.employeeId !== employeeId) throw new ForbiddenError('You can only cancel your own requests');
  if (request.status !== 'PENDING') {
    throw new ValidationError(
      `Cannot cancel a request with status ${request.status}. Only PENDING requests can be self-cancelled.`,
      'INVALID_STATUS',
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const req = await tx.leaveRequest.update({
      where: { id: requestId },
      data: { status: 'CANCELLED' },
      include: { leaveType: true, employee: true },
    });

    await writeAuditEvent({
      prisma: tx as unknown as PrismaClient,
      entityType: 'LEAVE_REQUEST',
      entityId: req.id,
      oldState: 'PENDING',
      newState: 'CANCELLED',
      actorUserId: ctx.actorId,
      ipAddress: ctx.ipAddress,
      traceId: ctx.traceId,
    });

    return req;
  });

  if (request.employee.manager) {
    await enqueueNotification({
      event: 'LEAVE_CANCELLED',
      requestId: updated.id,
      employeeEmail: updated.employee.email,
      employeeName: updated.employee.fullName,
      managerEmail: request.employee.manager.email,
      managerName: request.employee.manager.fullName,
      leaveType: updated.leaveType.label,
      startDate: updated.startDate.toISOString().split('T')[0]!,
      endDate: updated.endDate.toISOString().split('T')[0]!,
    });
  }

  return updated;
}
