import { FastifyInstance, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { AuthPayload } from '../types/index.js';

type RateLimitConfig = NonNullable<Parameters<FastifyInstance['rateLimit']>[0]>;
const sharedLimiters = new WeakMap<FastifyInstance, Map<string, preHandlerAsyncHookHandler>>();

/**
 * Returns a single shared `@fastify/rate-limit` handler per Fastify instance and bucketId
 * so route aliases (/post vs /posts, /api vs /api/v1, /new vs /) enforce one unified bucket.
 * Always prefixes keys with `<bucketId>:` so `@fastify/rate-limit`'s RedisStore (whose `child`
 * leaves method/url undefined for manual limiters) keeps separate action buckets isolated.
 */
export function getSharedLimiter(
  fastify: FastifyInstance,
  bucketId: string,
  options: RateLimitConfig
): preHandlerAsyncHookHandler {
  if (typeof fastify.rateLimit !== 'function') {
    return async () => {};
  }
  let buckets = sharedLimiters.get(fastify);
  if (!buckets) {
    buckets = new Map();
    sharedLimiters.set(fastify, buckets);
  }
  let limiter = buckets.get(bucketId);
  if (!limiter) {
    const baseKeyGen = options.keyGenerator || ipRateLimitKey;
    const namespacedOptions: RateLimitConfig = {
      ...options,
      skipOnError: options.skipOnError ?? true,
      keyGenerator: async (request: FastifyRequest) => {
        const key = await baseKeyGen(request);
        return `${bucketId}:${key}`;
      },
    };
    limiter = fastify.rateLimit(namespacedOptions);
    buckets.set(bucketId, limiter);
  }
  return limiter;
}

/**
 * Extracts and verifies a userId from either `request.userId` or a signed Bearer JWT.
 * Returns null for missing, malformed, or forged tokens so attackers cannot spoof rate-limit keys.
 */
export function extractVerifiedUserId(request: FastifyRequest): string | null {
  if (request.userId) {
    return request.userId;
  }
  const authHeader = request.headers.authorization;
  if (!authHeader) return null;

  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;

  try {
    const decoded = jwt.verify(token, config.jwtSecret) as AuthPayload & { id?: string };
    return decoded.userId || decoded.id || null;
  } catch {
    return null;
  }
}

/** Pure IP key for authentication, anti-brute-force, contact, and guest endpoints. */
export function ipRateLimitKey(request: FastifyRequest): string {
  return `ip:${request.ip}`;
}

/** User-scoped key for authenticated actions, falling back to IP for guests. */
export function userRateLimitKey(request: FastifyRequest): string {
  const userId = extractVerifiedUserId(request);
  return userId ? `user:${userId}` : `ip:${request.ip}`;
}

/** Hybrid `ip_<user_id>` key for global read/traffic limits so shared NAT users stay isolated. */
export function hybridRateLimitKey(request: FastifyRequest): string {
  const userId = extractVerifiedUserId(request);
  return userId ? `ip_${request.ip}_${userId}` : `ip_${request.ip}`;
}

/** Namespaced global bucket key so global limits never collide with route limiters in Redis. */
export function globalRateLimitKey(request: FastifyRequest): string {
  return `global:${hybridRateLimitKey(request)}`;
}
