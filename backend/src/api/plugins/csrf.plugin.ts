import fastifyCsrf from '@fastify/csrf-protection';
import type { FastifyInstance } from 'fastify';

// CSRF protection must be registered after @fastify/cookie and @fastify/session.
// State-mutating routes (POST/PUT/DELETE) require the client to send
// the CSRF token in the `x-csrf-token` header (set during session creation).
export async function registerCsrf(app: FastifyInstance): Promise<void> {
  await app.register(fastifyCsrf);
}
