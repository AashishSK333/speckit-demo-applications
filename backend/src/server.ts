import Fastify from 'fastify';
import fastifyCors from '@fastify/cors';
import fastifyHelmet from '@fastify/helmet';
import fastifySensible from '@fastify/sensible';
import fastifyCookie from '@fastify/cookie';
import fastifySession from '@fastify/session';
import fastifyRateLimit from '@fastify/rate-limit';
import fastifySwagger from '@fastify/swagger';
import fastifySwaggerUi from '@fastify/swagger-ui';
import Redis from 'ioredis';
import { PrismaClient } from './infra/db/generated/index.js';
import { config } from './config/index.js';
import { logger } from './config/logger.js';
import { authPlugin } from './api/v1/auth/index.js';
import { leaveRequestsPlugin } from './api/v1/leave-requests/index.js';
import { leaveTypesPlugin } from './api/v1/leave-types/index.js';
import { leaveBalancesPlugin } from './api/v1/leave-balances/index.js';
import { managersPlugin } from './api/v1/managers/index.js';
import { startHrSyncPoller } from './infra/hr-system/user-sync.service.js';
import { startNotificationWorker } from './infra/queue/notification.worker.js';
import { initTracing } from './config/tracing.js';
import { registerCsrf } from './api/plugins/csrf.plugin.js';
import { sanitisePlugin } from './api/plugins/sanitise.plugin.js';
import { metricsPlugin } from './api/plugins/metrics.plugin.js';

initTracing();

export async function buildApp(overridePrisma?: PrismaClient) {
  const prisma = overridePrisma ?? new PrismaClient();
  const app = Fastify({ logger: false, requestIdHeader: 'x-trace-id', genReqId: () => crypto.randomUUID() });

  await app.register(fastifyCors, { origin: config.frontendUrl, credentials: true });
  await app.register(fastifyHelmet);
  await app.register(fastifySensible);
  await app.register(fastifyCookie);
  await registerCsrf(app);
  await app.register(sanitisePlugin);

  const redis = new Redis(config.redis.url);
  await app.register(fastifySession, {
    secret: config.session.secret,
    cookie: { httpOnly: true, secure: config.nodeEnv === 'production', sameSite: 'strict', maxAge: 3600000 },
    store: {
      get: (sid, cb) => redis.get(`sess:${sid}`).then((v) => cb(null, v ? JSON.parse(v) : null)).catch(cb),
      set: (sid, sess, cb) => redis.setex(`sess:${sid}`, 3600, JSON.stringify(sess)).then(() => cb(null)).catch(cb),
      destroy: (sid, cb) => redis.del(`sess:${sid}`).then(() => cb(null)).catch(cb),
    } as any,
  });

  await app.register(fastifyRateLimit, { max: 100, timeWindow: '1 minute', redis });

  await app.register(fastifySwagger, {
    openapi: {
      info: { title: 'Employee Leave Tracker API', version: '1.0.0' },
      components: { securitySchemes: { cookieAuth: { type: 'apiKey', in: 'cookie', name: 'sessionId' } } },
    },
  });
  await app.register(fastifySwaggerUi, { routePrefix: '/docs' });
  await app.register(metricsPlugin);

  // Auth middleware — attach user to request
  app.addHook('onRequest', async (req, reply) => {
    const publicPaths = ['/v1/auth/login', '/v1/auth/callback', '/v1/leave-types', '/docs'];
    if (publicPaths.some((p) => req.url.startsWith(p))) return;
    const userId = (req as any).session?.get('user_id');
    if (!userId) return reply.code(401).send({ message: 'Unauthorized' });
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) return reply.code(401).send({ message: 'Unauthorized' });
    (req as any).user = user;
  });

  await app.register(authPlugin, { prefix: '/v1/auth', prisma });
  await app.register(leaveTypesPlugin, { prefix: '/v1/leave-types', prisma });
  await app.register(leaveRequestsPlugin, { prefix: '/v1/leave-requests', prisma });
  await app.register(leaveBalancesPlugin, { prefix: '/v1/leave-balances', prisma });
  await app.register(managersPlugin, { prefix: '/v1/managers', prisma });

  return app;
}

async function start() {
  const prisma = new PrismaClient();
  const app = await buildApp(prisma);

  await prisma.$connect();
  startHrSyncPoller(prisma);
  startNotificationWorker();

  await app.listen({ port: config.port, host: '0.0.0.0' });
  logger.info({ port: config.port }, 'Server started');
}

start().catch((err) => {
  logger.error(err, 'Server failed to start');
  process.exit(1);
});
