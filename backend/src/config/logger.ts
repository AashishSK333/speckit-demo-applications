import pino from 'pino';
import crypto from 'node:crypto';
import { config } from './index.js';

export const logger = pino({
  level: config.nodeEnv === 'test' ? 'silent' : 'info',
  formatters: {
    level(label) {
      return { level: label };
    },
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  base: {
    service: 'leave-tracker-api',
  },
  serializers: {
    req(req) {
      return {
        method: req.method,
        url: req.url,
        trace_id: req.headers['x-trace-id'] ?? null,
        correlation_id: req.headers['x-correlation-id'] ?? null,
      };
    },
  },
  redact: {
    paths: ['req.headers.authorization', 'req.headers.cookie'],
    censor: '[REDACTED]',
  },
});

export function hashUserId(userId: string): string {
  return crypto.createHash('sha256').update(userId).digest('hex').slice(0, 16);
}
