function required(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`Missing required environment variable: ${key}`);
  return value;
}

function optional(key: string, fallback: string): string {
  return process.env[key] ?? fallback;
}

export const config = {
  nodeEnv: optional('NODE_ENV', 'development'),
  port: parseInt(optional('PORT', '3001'), 10),
  appBaseUrl: optional('APP_BASE_URL', 'http://localhost:3001'),
  frontendUrl: optional('FRONTEND_URL', 'http://localhost:5173'),

  db: {
    url: required('DATABASE_URL'),
  },

  redis: {
    url: required('REDIS_URL'),
  },

  session: {
    secret: required('SESSION_SECRET'),
  },

  oidc: {
    issuerUrl: required('OIDC_ISSUER_URL'),
    clientId: required('OIDC_CLIENT_ID'),
    clientSecret: required('OIDC_CLIENT_SECRET'),
  },

  hrSystem: {
    baseUrl: required('HR_SYSTEM_BASE_URL'),
    apiKey: required('HR_SYSTEM_API_KEY'),
  },

  smtp: {
    host: required('SMTP_HOST'),
    port: parseInt(optional('SMTP_PORT', '587'), 10),
    user: required('SMTP_USER'),
    pass: required('SMTP_PASS'),
    from: required('EMAIL_FROM'),
  },

  audit: {
    hmacKeyVaultPath: required('AUDIT_HMAC_KEY_VAULT_PATH'),
    hmacMasterKey: required('AUDIT_HMAC_MASTER_KEY'),
  },
} as const;
