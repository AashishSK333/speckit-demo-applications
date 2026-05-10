import type { FastifyPluginAsync } from 'fastify';

const HTML_TAG_RE = /<[^>]*>/g;

function stripHtml(value: unknown): unknown {
  if (typeof value === 'string') return value.replace(HTML_TAG_RE, '');
  if (Array.isArray(value)) return value.map(stripHtml);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, stripHtml(v)]));
  }
  return value;
}

// Strip HTML tags from all string fields in request bodies to prevent stored XSS.
export const sanitisePlugin: FastifyPluginAsync = async (fastify) => {
  fastify.addHook('preValidation', async (req) => {
    if (req.body) {
      req.body = stripHtml(req.body);
    }
  });
};
