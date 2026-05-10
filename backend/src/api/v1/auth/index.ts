import type { FastifyPluginAsync } from 'fastify';
import { Issuer, generators } from 'openid-client';
import { PrismaClient } from '../../../infra/db/generated/index.js';
import { config } from '../../../config/index.js';
import { logger } from '../../../config/logger.js';
import { syncUsers } from '../../../infra/hr-system/user-sync.service.js';

let oidcClient: any = null;

async function getOidcClient() {
  if (oidcClient) return oidcClient;
  const issuer = await Issuer.discover(config.oidc.issuerUrl);
  oidcClient = new issuer.Client({
    client_id: config.oidc.clientId,
    client_secret: config.oidc.clientSecret,
    redirect_uris: [`${config.appBaseUrl}/v1/auth/callback`],
    response_types: ['code'],
  });
  return oidcClient;
}

export const authPlugin: FastifyPluginAsync<{ prisma: PrismaClient }> = async (fastify, opts) => {
  const { prisma } = opts;

  fastify.get('/login', async (req, reply) => {
    const client = await getOidcClient();
    const codeVerifier = generators.codeVerifier();
    const codeChallenge = generators.codeChallenge(codeVerifier);
    const state = generators.state();

    (req as any).session.set('oidc_state', state);
    (req as any).session.set('oidc_code_verifier', codeVerifier);

    const url = client.authorizationUrl({
      scope: 'openid email profile',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });

    return reply.redirect(url);
  });

  fastify.get('/callback', async (req, reply) => {
    try {
      const client = await getOidcClient();
      const params = client.callbackParams(req.url);
      const state = (req as any).session.get('oidc_state');
      const codeVerifier = (req as any).session.get('oidc_code_verifier');

      const tokenSet = await client.callback(
        `${config.appBaseUrl}/v1/auth/callback`,
        params,
        { state, code_verifier: codeVerifier },
      );

      const claims = tokenSet.claims();
      const sub = claims.sub;

      // Upsert user from token claims, then sync from HR
      let user = await prisma.user.findUnique({ where: { ssoSubject: sub } });
      if (!user) {
        await syncUsers(prisma);
        user = await prisma.user.findUnique({ where: { ssoSubject: sub } });
      }

      if (!user || !user.isActive) {
        return reply.code(403).send({ message: 'Access denied. Your account is not active.' });
      }

      (req as any).session.set('user_id', user.id);
      logger.info({ userId: user.id }, 'User logged in');

      return reply.redirect(config.frontendUrl);
    } catch (err) {
      logger.error({ err }, 'OIDC callback failed');
      return reply.code(400).send({ message: 'Authentication failed' });
    }
  });

  fastify.post('/logout', async (req, reply) => {
    await (req as any).session.destroy();
    return reply.code(204).send();
  });
};
