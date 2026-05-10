import type { FastifyPluginAsync } from 'fastify';
import { PrismaClient } from '../../../infra/db/generated/index.js';
import {
  approveLeaveRequest,
  rejectLeaveRequest,
  ValidationError,
  ForbiddenError,
} from '../../../domain/leave/leave-request.service.js';

export const managersPlugin: FastifyPluginAsync<{ prisma: PrismaClient }> = async (fastify, opts) => {
  const { prisma } = opts;

  // GET /v1/managers/me/pending-requests
  fastify.get('/me/pending-requests', async (req, reply) => {
    const user = (req as any).user;
    const { cursor, limit = 20 } = req.query as any;

    const take = Math.min(parseInt(limit, 10) || 20, 100);
    const where: any = {
      status: 'PENDING',
      employee: { managerId: user.id },
    };
    if (cursor) where.id = { lt: cursor };

    const items = await prisma.leaveRequest.findMany({
      where,
      include: { leaveType: true, employee: true },
      orderBy: { submittedAt: 'asc' },
      take: take + 1,
    });

    const hasMore = items.length > take;
    const data = items.slice(0, take);

    return reply.send({
      data,
      pagination: { nextCursor: hasMore ? data[data.length - 1]?.id ?? null : null, hasMore },
    });
  });

  // POST /v1/managers/me/pending-requests/:id/approve
  fastify.post('/me/pending-requests/:requestId/approve', {
    schema: {
      body: {
        type: 'object',
        required: ['comment'],
        properties: {
          comment: { type: 'string', minLength: 1, maxLength: 1000 },
        },
        additionalProperties: false,
      },
    },
  }, async (req, reply) => {
    const user = (req as any).user;
    const { requestId } = req.params as any;
    const { comment } = req.body as any;

    try {
      const request = await approveLeaveRequest({
        prisma,
        requestId,
        managerId: user.id,
        comment,
        ctx: { actorId: user.id, ipAddress: req.ip, traceId: req.id },
      });
      return reply.send(request);
    } catch (err) {
      if (err instanceof ValidationError) return reply.code(400).send({ code: err.code, message: err.message });
      if (err instanceof ForbiddenError) return reply.code(403).send({ code: 'FORBIDDEN', message: err.message });
      throw err;
    }
  });

  // POST /v1/managers/me/pending-requests/:id/reject
  fastify.post('/me/pending-requests/:requestId/reject', {
    schema: {
      body: {
        type: 'object',
        required: ['comment'],
        properties: {
          comment: { type: 'string', minLength: 1, maxLength: 1000 },
        },
        additionalProperties: false,
      },
    },
  }, async (req, reply) => {
    const user = (req as any).user;
    const { requestId } = req.params as any;
    const { comment } = req.body as any;

    try {
      const request = await rejectLeaveRequest({
        prisma,
        requestId,
        managerId: user.id,
        comment,
        ctx: { actorId: user.id, ipAddress: req.ip, traceId: req.id },
      });
      return reply.send(request);
    } catch (err) {
      if (err instanceof ValidationError) return reply.code(400).send({ code: err.code, message: err.message });
      if (err instanceof ForbiddenError) return reply.code(403).send({ code: 'FORBIDDEN', message: err.message });
      throw err;
    }
  });

  // GET /v1/managers/me/team-calendar
  fastify.get('/me/team-calendar', async (req, reply) => {
    const user = (req as any).user;
    const { year, month } = req.query as any;

    if (!year || !month) return reply.code(400).send({ code: 'INVALID_PARAMS', message: 'year and month are required' });

    const y = parseInt(year, 10);
    const m = parseInt(month, 10);
    const startOfMonth = new Date(y, m - 1, 1);
    const endOfMonth = new Date(y, m, 0);

    const absences = await prisma.leaveRequest.findMany({
      where: {
        status: 'APPROVED',
        employee: { managerId: user.id },
        startDate: { lte: endOfMonth },
        endDate: { gte: startOfMonth },
      },
      include: { leaveType: true, employee: true },
      orderBy: { startDate: 'asc' },
    });

    return reply.send({
      year: y,
      month: m,
      absences: absences.map((a) => ({
        employee: { id: a.employee.id, fullName: a.employee.fullName, email: a.employee.email, department: a.employee.department },
        startDate: a.startDate.toISOString().split('T')[0],
        endDate: a.endDate.toISOString().split('T')[0],
        leaveType: a.leaveType,
      })),
    });
  });
};
