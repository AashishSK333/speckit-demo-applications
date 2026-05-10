import type { FastifyPluginAsync } from 'fastify';
import { logger } from '../../config/logger.js';

interface Metrics {
  leaveRequestsTotal: number;
  leaveRequestsSucceeded: number;
  leaveRequestsFailed: number;
  notificationsEnqueued: number;
}

const metrics: Metrics = {
  leaveRequestsTotal: 0,
  leaveRequestsSucceeded: 0,
  leaveRequestsFailed: 0,
  notificationsEnqueued: 0,
};

export function incrementMetric(key: keyof Metrics): void {
  metrics[key]++;
}

export const metricsPlugin: FastifyPluginAsync = async (fastify) => {
  // Expose Prometheus-compatible metrics endpoint
  fastify.get('/metrics', async (_req, reply) => {
    const lines = Object.entries(metrics).map(
      ([k, v]) => `leave_tracker_${k} ${v}`,
    );
    return reply.header('Content-Type', 'text/plain').send(lines.join('\n'));
  });

  // Track request latency
  fastify.addHook('onResponse', (req, reply, done) => {
    const duration = reply.elapsedTime;
    logger.info(
      { method: req.method, url: req.routeOptions?.url, status: reply.statusCode, duration_ms: Math.round(duration) },
      'request completed',
    );
    done();
  });
};
