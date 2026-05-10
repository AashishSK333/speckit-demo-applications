import type { FastifyPluginAsync } from 'fastify';
import { PrismaClient } from '../../../infra/db/generated/index.js';

export const leaveTypesPlugin: FastifyPluginAsync<{ prisma: PrismaClient }> = async (fastify, opts) => {
  fastify.get('/', async (_req, reply) => {
    const types = await opts.prisma.leaveType.findMany({ orderBy: { label: 'asc' } });
    return reply.send({ data: types });
  });
};
