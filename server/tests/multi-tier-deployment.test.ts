import { describe, it, expect, afterEach } from 'vitest';
import { FastifyInstance } from 'fastify';
import { createApp } from '../src/app.js';
import { parseRuntimeDeploymentConfig, parseTrustProxy } from '../src/config/env.js';
import { RedisRateLimitClient } from '../src/utils/redis.js';
import { MockUserRepository } from './mocks/mock-user.repository.js';
import { MockSessionRepository } from './mocks/mock-session.repository.js';
import { MockPostRepository } from './mocks/mock-post.repository.js';
import { MockContactRepository } from './mocks/mock-contact.repository.js';

function createFakeRedisClient(options?: { failRateLimit?: boolean; failPing?: boolean }) {
  const counts = new Map<string, number>();
  const recordedKeys: string[] = [];

  const client: RedisRateLimitClient = {
    ping: async () => {
      if (options?.failPing) throw new Error('Redis unreachable');
      return 'PONG';
    },
    quit: async () => 'OK',
    disconnect: () => {},
    defineCommand: () => {},
    rateLimit: (...args: unknown[]) => {
      const key = String(args[0] ?? '');
      const timeWindow = Number(args[1] ?? 60000);
      const cb = args[args.length - 1] as (err: Error | null, res?: [number, number]) => void;

      if (options?.failRateLimit) {
        cb(new Error('ECONNRESET'));
        return;
      }

      recordedKeys.push(key);
      const next = (counts.get(key) || 0) + 1;
      counts.set(key, next);
      cb(null, [next, timeWindow]);
    },
    rateLimitRead: (...args: unknown[]) => {
      const key = String(args[0] ?? '');
      const cb = args[args.length - 1] as (err: Error | null, res?: [number, number]) => void;
      cb(null, [counts.get(key) || 0, 60000]);
    },
  };

  return { client, counts, recordedKeys };
}

describe('Multi-Tier Deployment Configuration & Redis Mode', () => {
  let app: FastifyInstance | null = null;

  afterEach(async () => {
    if (app) {
      await app.close();
      app = null;
    }
  });

  it('configures free, single, and multi modes cleanly and fails closed if multi lacks REDIS_URL in prod', () => {
    const freeCfg = parseRuntimeDeploymentConfig({
      NODE_ENV: 'production',
      DEPLOYMENT_MODE: 'free',
    });
    expect(freeCfg.deployment.mode).toBe('free');
    expect(freeCfg.db.poolMax).toBe(5);
    expect(freeCfg.rateLimit.store).toBe('memory');
    expect(freeCfg.cookie.sameSite).toBe('lax');
    expect(freeCfg.cookie.secure).toBe(true);

    const singleWithRedis = parseRuntimeDeploymentConfig({
      NODE_ENV: 'production',
      DEPLOYMENT_MODE: 'single',
      REDIS_URL: 'rediss://default:pass@upstash.io:6379',
      COOKIE_SAMESITE: 'none',
      CLIENT_URL: 'https://app.example.com,https://www.example.com',
    });
    expect(singleWithRedis.db.poolMax).toBe(10);
    expect(singleWithRedis.rateLimit.store).toBe('redis');
    expect(singleWithRedis.cookie.sameSite).toBe('none');
    expect(singleWithRedis.cookie.secure).toBe(true);
    expect(singleWithRedis.allowedClientOrigins).toEqual([
      'https://app.example.com',
      'https://www.example.com',
    ]);

    expect(() =>
      parseRuntimeDeploymentConfig({
        NODE_ENV: 'production',
        DEPLOYMENT_MODE: 'multi',
      })
    ).toThrow(/REDIS_URL/);

    expect(() =>
      parseRuntimeDeploymentConfig({
        NODE_ENV: 'production',
        DEPLOYMENT_MODE: 'multi',
        REDIS_URL: 'redis://localhost:6379',
        RATE_LIMIT_STORE: 'memory',
      })
    ).toThrow(/cannot be forced to memory/);

    expect(typeof parseTrustProxy('2')).toBe('function');
    expect(parseTrustProxy('127.0.0.1, 10.0.0.0/8')).toEqual(['127.0.0.1', '10.0.0.0/8']);
  });

  it('namespaces per-route buckets in RedisStore so auth-login and post-create never collide across replicas', async () => {
    const fakeRedis = createFakeRedisClient();

    app = await createApp({
      userRepository: new MockUserRepository(),
      sessionRepository: new MockSessionRepository(),
      postRepository: new MockPostRepository(),
      contactRepository: new MockContactRepository(),
      redisClient: fakeRedis.client,
      enableRateLimitInTest: true,
    });
    await app.ready();

    // Hit /api/v1/posts/new 4 times as guest -> 5th returns 429
    for (let i = 0; i < 4; i++) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/posts/new',
        payload: {
          title: `Redis Confession ${i}`,
          content: 'Confession body exceeding minimum character length cleanly.',
          format: 'confession',
        },
      });
      expect(res.statusCode).toBe(201);
    }

    const blockedPost = await app.inject({
      method: 'POST',
      url: '/api/v1/posts',
      payload: {
        title: 'Blocked Redis Confession 5',
        content: 'Confession body exceeding minimum character length cleanly.',
        format: 'confession',
      },
    });
    expect(blockedPost.statusCode).toBe(429);

    // /login on the exact same IP uses a distinct Redis bucket prefix and is NOT blocked by post-create
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'nonexistent@example.com', password: 'password123' },
    });
    expect(loginRes.statusCode).toBe(400);

    expect(fakeRedis.recordedKeys.some((k) => k.includes('post-create:ip:'))).toBe(true);
    expect(fakeRedis.recordedKeys.some((k) => k.includes('auth-login:ip:'))).toBe(true);

    // Hit a route using the global default limiter to verify global key namespacing too
    const feedRes = await app.inject({ method: 'GET', url: '/api/v1/posts/feed' });
    expect(feedRes.statusCode).toBe(200);
    expect(fakeRedis.recordedKeys.some((k) => k.includes('global:ip_'))).toBe(true);
  });

  it('fails open on transient Redis rate-limit errors (skipOnError) and reports Redis in /health/ready', async () => {
    const flakyRedis = createFakeRedisClient({ failRateLimit: true, failPing: false });

    app = await createApp({
      userRepository: new MockUserRepository(),
      sessionRepository: new MockSessionRepository(),
      postRepository: new MockPostRepository(),
      contactRepository: new MockContactRepository(),
      redisClient: flakyRedis.client,
      enableRateLimitInTest: true,
      observabilityChecks: {
        checkDatabase: async () => ({ ok: true, latencyMs: 2 }),
        checkRealtime: async () => ({ ok: true, latencyMs: 3 }),
      },
    });
    await app.ready();

    const feedRes = await app.inject({
      method: 'GET',
      url: '/api/v1/posts/feed',
    });
    expect(feedRes.statusCode).toBe(200);

    const readyRes = await app.inject({
      method: 'GET',
      url: '/health/ready',
    });
    expect(readyRes.statusCode).toBe(200);
    const body = JSON.parse(readyRes.body);
    expect(body.checks.redis.ok).toBe(true);
  });
});
