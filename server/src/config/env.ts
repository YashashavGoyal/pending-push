import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export type DeploymentMode = 'free' | 'single' | 'multi';
export type RateLimitStoreMode = 'auto' | 'memory' | 'redis';
export type CookieSameSiteMode = 'lax' | 'none' | 'strict';
export type TrustProxyFunction = (address: string, hop: number) => boolean;
export type TrustProxySetting = boolean | string | string[] | TrustProxyFunction;

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw?.trim()) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function parseTrustProxy(raw: string | undefined): TrustProxySetting {
  const val = raw?.trim();
  if (!val || val.toLowerCase() === 'true') return true;
  if (val.toLowerCase() === 'false') return false;
  if (/^\d+$/.test(val)) {
    const hops = Number.parseInt(val, 10);
    return (_address: string, hop: number) => hop < hops;
  }
  if (val.includes(',')) {
    return val
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return val;
}

export function parseRuntimeDeploymentConfig(rawEnv: Record<string, string | undefined>) {
  const nodeEnv = rawEnv.NODE_ENV?.trim() || 'development';
  const rawMode = (rawEnv.DEPLOYMENT_MODE?.trim().toLowerCase() || 'single') as DeploymentMode;
  if (!['free', 'single', 'multi'].includes(rawMode)) {
    throw new Error(`Invalid DEPLOYMENT_MODE "${rawMode}". Expected "free", "single", or "multi".`);
  }

  const rawRequestedStore = (rawEnv.RATE_LIMIT_STORE?.trim().toLowerCase() || 'auto') as RateLimitStoreMode;
  if (!['auto', 'memory', 'redis'].includes(rawRequestedStore)) {
    throw new Error(`Invalid RATE_LIMIT_STORE "${rawRequestedStore}". Expected "auto", "memory", or "redis".`);
  }

  const redisUrl = rawEnv.REDIS_URL?.trim() || '';

  if (rawMode === 'multi' && nodeEnv === 'production' && !redisUrl) {
    throw new Error('CRITICAL: REDIS_URL environment variable must be set when DEPLOYMENT_MODE=multi in production.');
  }
  if (rawRequestedStore === 'redis' && !redisUrl) {
    throw new Error('CRITICAL: REDIS_URL environment variable must be set when RATE_LIMIT_STORE=redis.');
  }
  if (rawMode === 'multi' && rawRequestedStore === 'memory' && nodeEnv === 'production') {
    throw new Error('CRITICAL: RATE_LIMIT_STORE cannot be forced to memory when DEPLOYMENT_MODE=multi in production.');
  }

  const resolvedRateLimitStore: 'memory' | 'redis' =
    rawRequestedStore === 'memory'
      ? 'memory'
      : rawRequestedStore === 'redis' || Boolean(redisUrl)
      ? 'redis'
      : 'memory';

  const rawSameSite = (rawEnv.COOKIE_SAMESITE?.trim().toLowerCase() || 'lax') as CookieSameSiteMode;
  if (!['lax', 'none', 'strict'].includes(rawSameSite)) {
    throw new Error(`Invalid COOKIE_SAMESITE "${rawSameSite}". Expected "lax", "none", or "strict".`);
  }

  const rawCookieSecure = rawEnv.COOKIE_SECURE?.trim().toLowerCase();
  const cookieSecure =
    rawCookieSecure === 'true'
      ? true
      : rawCookieSecure === 'false'
      ? false
      : nodeEnv === 'production' || rawSameSite === 'none';

  const rawClientUrl = rawEnv.CLIENT_URL?.trim() || 'http://localhost:3000';
  const primaryClientUrl = rawClientUrl.split(',')[0].trim() || 'http://localhost:3000';
  const extraClientUrls = [rawClientUrl, rawEnv.CLIENT_URLS || '']
    .join(',')
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);

  const defaultPoolMax = rawMode === 'free' ? 5 : 10;

  return {
    nodeEnv,
    deployment: {
      mode: rawMode,
      instanceId:
        rawEnv.HOSTNAME?.trim() ||
        rawEnv.RENDER_INSTANCE_ID?.trim() ||
        crypto.randomBytes(4).toString('hex'),
    },
    redis: {
      url: redisUrl,
    },
    rateLimit: {
      requestedStore: rawRequestedStore,
      store: resolvedRateLimitStore,
    },
    db: {
      poolMax: parsePositiveInt(rawEnv.DB_POOL_MAX, defaultPoolMax),
      idleTimeoutSeconds: parsePositiveInt(rawEnv.DB_IDLE_TIMEOUT, 20),
      connectTimeoutSeconds: parsePositiveInt(rawEnv.DB_CONNECT_TIMEOUT, 10),
    },
    server: {
      trustProxy: parseTrustProxy(rawEnv.TRUST_PROXY),
      enableSwagger:
        rawEnv.ENABLE_SWAGGER?.trim().toLowerCase() === 'true' ||
        (rawEnv.ENABLE_SWAGGER?.trim().toLowerCase() !== 'false' && nodeEnv !== 'production'),
    },
    cookie: {
      sameSite: rawSameSite,
      domain: rawEnv.COOKIE_DOMAIN?.trim() || undefined,
      secure: cookieSecure,
    },
    clientUrl: primaryClientUrl,
    allowedClientOrigins: Array.from(new Set(extraClientUrls)),
  };
}

const runtimeConfig = parseRuntimeDeploymentConfig(process.env);
const rawJwtSecret = process.env.JWT_SECRET_KEY?.trim();

if (!rawJwtSecret && runtimeConfig.nodeEnv === 'production') {
  throw new Error('CRITICAL: JWT_SECRET_KEY environment variable must be set in production.');
}

const fallbackEphemeralSecret = crypto.randomBytes(32).toString('hex');

export const config = {
  port: parseInt(process.env.PORT || '5000', 10),
  host: process.env.HOST || (runtimeConfig.nodeEnv === 'production' ? '0.0.0.0' : '127.0.0.1'),
  clientUrl: runtimeConfig.clientUrl,
  allowedClientOrigins: runtimeConfig.allowedClientOrigins,
  jwtSecret: rawJwtSecret || fallbackEphemeralSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
  nodeEnv: runtimeConfig.nodeEnv,
  internalHealthKey: process.env.INTERNAL_HEALTH_KEY?.trim() || '',
  databaseUrl: process.env.DATABASE_URL || '',
  deployment: runtimeConfig.deployment,
  redis: runtimeConfig.redis,
  rateLimit: runtimeConfig.rateLimit,
  db: runtimeConfig.db,
  server: runtimeConfig.server,
  cookie: runtimeConfig.cookie,
  omnisocket: {
    url: process.env.OMNISOCKET_URL || 'https://omni-socket.onrender.com',
    appId: process.env.OMNISOCKET_APP_ID || '',
    apiKey: process.env.OMNISOCKET_API_KEY || '',
  },
  email: {
    provider: (process.env.EMAIL_PROVIDER?.trim().toLowerCase() ||
      (process.env.SMTP_HOST?.trim()
        ? 'smtp'
        : process.env.RESEND_API_KEY?.trim()
        ? 'resend'
        : process.env.EMAIL_WEBHOOK_URL?.trim()
        ? 'webhook'
        : 'dev')) as 'smtp' | 'resend' | 'webhook' | 'dev',
    from: process.env.EMAIL_FROM?.trim() || 'Pending Push <no-reply@pendingpush.dev>',
    smtp: {
      host: process.env.SMTP_HOST?.trim() || '',
      port: parsePositiveInt(process.env.SMTP_PORT, 587),
      secure: process.env.SMTP_SECURE?.trim().toLowerCase() === 'true',
      user: process.env.SMTP_USER?.trim() || '',
      pass: process.env.SMTP_PASS?.trim() || '',
    },
    resendApiKey: process.env.RESEND_API_KEY?.trim() || '',
    webhookUrl: process.env.EMAIL_WEBHOOK_URL?.trim() || '',
    webhookSecret: process.env.EMAIL_WEBHOOK_SECRET?.trim() || '',
  },
};
