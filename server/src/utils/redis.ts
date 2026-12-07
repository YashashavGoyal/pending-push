import { Redis, RedisOptions } from 'ioredis';
import { config } from '../config/env.js';

export interface RedisCheckResult {
  ok: boolean;
  latencyMs: number;
  error?: string;
  skipped?: boolean;
}

export interface RedisRateLimitClient {
  ping(): Promise<string>;
  quit(): Promise<unknown>;
  disconnect(): void;
  defineCommand?: (
    name: string,
    definition: { numberOfKeys?: number; lua: string }
  ) => void;
  rateLimit?: (...args: unknown[]) => void;
  rateLimitRead?: (...args: unknown[]) => void;
}

/**
 * Creates a fail-open ioredis client tailored for Fastify rate limiting and health probes.
 * Supports both `redis://` and TLS `rediss://` URLs (e.g., Upstash / Render / ElastiCache).
 */
export function createRateLimitRedisClient(redisUrl: string): Redis {
  const options: RedisOptions = {
    connectTimeout: 5000,
    maxRetriesPerRequest: 1,
    enableReadyCheck: true,
    enableOfflineQueue: false,
    retryStrategy: (times: number) => Math.min(times * 250, 3000),
  };

  const client = new Redis(redisUrl, options);

  client.on('error', (err: Error) => {
    if (config.nodeEnv === 'development') {
      console.warn('[Redis:rateLimit] connection error (falling back via skipOnError):', err.message);
    }
  });

  return client;
}

/**
 * Checks Redis readiness with a short timeout so `/health/ready` cannot hang indefinitely.
 */
export async function checkRedisHealth(client: RedisRateLimitClient): Promise<RedisCheckResult> {
  const start = performance.now();
  try {
    await Promise.race([
      client.ping(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Redis probe timed out')), 2000)
      ),
    ]);
    return { ok: true, latencyMs: Math.round(performance.now() - start) };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - start),
      error: err instanceof Error ? err.message : 'Redis check failed',
    };
  }
}
