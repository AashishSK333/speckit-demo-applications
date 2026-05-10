import type { FastifyPluginAsync } from 'fastify';
import { PrismaClient } from '../../../infra/db/generated/index.js';
import {
  submitLeaveRequest,
  approveLeaveRequest,
  rejectLeaveRequest,
  cancelLeaveRequest,
  ValidationError,
  ForbiddenError,
} from '../../../domain/leave/leave-request.service.js';
import { getFiscalYear } from '../../../domain/leave/leave-balance.service.js';

export const leaveRequestsPlugin: FastifyPluginAsync<{ prisma: PrismaClient }> = async (fastify, opts) => {
  const { prisma } = opts;

  // POST /v1/leave-requests — submit
  fastify.post('/', {
    schema: {
      body: {
        type: 'object',
        required: ['leaveTypeId', 'startDate', 'endDate'],
        properties: {
          leaveTypeId: { type: 'string', format: 'uuid' },
          startDate: { type: 'string', format: 'date' },
          endDate: { type: 'string', format: 'date' },
          reason: { type: 'string', maxLength: 500 },
        },
        additionalProperties: false,
      },
    },
  }, async (req, reply) => {
    const user = (req as any).user;
    const { leaveTypeId, startDate, endDate, reason } = req.body as any;

    const fyConfig = await prisma.fiscalYearConfig.findFirst() ?? { fiscalYearStartMonth: 1, fiscalYearStartDay: 1 };

    try {
      const request = await submitLeaveRequest({
        prisma,
        employeeId: user.id,
        leaveTypeId,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        reason,
        fiscalYearConfig: fyConfig,
        ctx: { actorId: user.id, ipAddress: req.ip, traceId: req.id },
      });
      return reply.code(201).send(request);
    } catch (err) {
      if (err instanceof ValidationError) return reply.code(422).send({ code: err.code, message: err.message });
      throw err;
    }
  });

  // GET /v1/leave-requests — employee history
  fastify.get('/', async (req, reply) => {
    const user = (req as any).user;
    const { cursor, limit = 20, status } = req.query as any;

    const take = Math.min(parseInt(limit, 10) || 20, 100);
    const where: any = { employeeId: user.id };
    if (status) where.status = status;
    if (cursor) where.id = { lt: cursor };

    const items = await prisma.leaveRequest.findMany({
      where,
      include: { leaveType: true },
      orderBy: { submittedAt: 'desc' },
      take: take + 1,
    });

    const hasMore = items.length > take;
    const data = items.slice(0, take);

    return reply.send({
      data,
      pagination: { nextCursor: hasMore ? data[data.length - 1]?.id ?? null : null, hasMore },
    });
  });

  // GET /v1/leave-requests/:id
  fastify.get('/:requestId', async (req, reply) => {
    const user = (req as any).user;
    const { requestId } = req.params as any;

    const request = await prisma.leaveRequest.findUnique({
      where: { id: requestId },
      include: { leaveType: true, employee: true },
    });

    if (!request) return reply.code(404).send({ code: 'NOT_FOUND', message: 'Request not found' });

    const isOwner = request.employeeId === user.id;
    const isManager = request.employee.managerId === user.id;
    if (!isOwner && !isManager) {
      return reply.code(403).send({ code: 'FORBIDDEN', message: 'Access denied' });
    }

    return reply.send(request);
  });

  // POST /v1/leave-requests/:id/cancel
  fastify.post('/:requestId/cancel', async (req, reply) => {
    const user = (req as any).user;
    const { requestId } = req.params as any;

    try {
      const request = await cancelLeaveRequest({
        prisma,
        requestId,
        employeeId: user.id,
        ctx: { actorId: user.id, ipAddress: req.ip, traceId: req.id },
      });
      return reply.send(request);
    } catch (err) {
      if (err instanceof ValidationError) return reply.code(400).send({ code: err.code, message: err.message });
      if (err instanceof ForbiddenError) return reply.code(403).send({ code: 'FORBIDDEN', message: err.message });
      throw err;
    }
  });
};
