import type { FastifyPluginAsync } from 'fastify';
import { PrismaClient } from '../../../infra/db/generated/index.js';
import { getBalances, getFiscalYear } from '../../../domain/leave/leave-balance.service.js';

export const leaveBalancesPlugin: FastifyPluginAsync<{ prisma: PrismaClient }> = async (fastify, opts) => {
  const { prisma } = opts;

  fastify.get('/', async (req, reply) => {
    const user = (req as any).user;
    const query = req.query as any;

    const fyConfig = await prisma.fiscalYearConfig.findFirst() ?? { fiscalYearStartMonth: 1, fiscalYearStartDay: 1 };
    const fiscalYear = query.fiscalYear
      ? parseInt(query.fiscalYear, 10)
      : getFiscalYear(new Date(), fyConfig.fiscalYearStartMonth, fyConfig.fiscalYearStartDay);

    const balances = await getBalances(prisma, user.id, fiscalYear);
    return reply.send({ fiscalYear, data: balances });
  });
};
