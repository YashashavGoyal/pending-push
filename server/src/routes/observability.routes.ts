import crypto from 'node:crypto';
import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { sql } from 'drizzle-orm';
import { config } from '../config/env.js';
import { db } from '../db/index.js';

export interface ReadinessCheckResult {
  ok: boolean;
  latencyMs: number;
  error?: string;
  skipped?: boolean;
}

export interface ObservabilityChecks {
  checkDatabase?: () => Promise<ReadinessCheckResult>;
  checkRealtime?: () => Promise<ReadinessCheckResult>;
  checkRedis?: () => Promise<ReadinessCheckResult>;
}

const LOOPBACK_IPS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

function hasValidInternalKey(request: FastifyRequest): boolean {
  if (!config.internalHealthKey) return false;
  const headerVal = request.headers['x-internal-key'];
  if (typeof headerVal !== 'string') return false;
  const expected = Buffer.from(config.internalHealthKey, 'utf8');
  const provided = Buffer.from(headerVal.trim(), 'utf8');
  if (expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(expected, provided);
}

function isAuthorizedInternalRequest(request: FastifyRequest): boolean {
  if (hasValidInternalKey(request)) return true;
  if (config.nodeEnv !== 'production') return true;
  const remoteIp = request.socket?.remoteAddress || '';
  return !config.internalHealthKey && LOOPBACK_IPS.has(remoteIp);
}

async function defaultCheckDatabase(): Promise<ReadinessCheckResult> {
  const start = performance.now();
  try {
    await Promise.race([
      db.execute(sql`SELECT 1`),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Database probe timed out')), 3000)),
    ]);
    return { ok: true, latencyMs: Math.round(performance.now() - start) };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - start),
      error: err instanceof Error ? err.message : 'Database check failed',
    };
  }
}

async function defaultCheckRealtime(): Promise<ReadinessCheckResult> {
  const start = performance.now();
  if (!config.omnisocket.url) {
    return { ok: false, latencyMs: 0, error: 'OmniSocket URL not configured' };
  }
  try {
    const res = await fetch(`${config.omnisocket.url.replace(/\/+$/, '')}/health`, {
      signal: AbortSignal.timeout(2000),
    });
    return {
      ok: res.ok,
      latencyMs: Math.round(performance.now() - start),
      ...(res.ok ? {} : { error: `HTTP ${res.status}` }),
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - start),
      error: err instanceof Error ? err.message : 'Realtime check failed',
    };
  }
}

function escapeLabelValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

export const registerObservabilityRoutes = (
  fastify: FastifyInstance,
  checks?: ObservabilityChecks
): void => {
  const checkDatabase = checks?.checkDatabase || defaultCheckDatabase;
  const checkRealtime = checks?.checkRealtime || defaultCheckRealtime;

  const requestCounts = new Map<string, number>();
  let durationSumSeconds = 0;
  let durationCount = 0;

  fastify.addHook('onResponse', async (request, reply) => {
    const route = request.routeOptions?.url || request.url.split('?')[0] || 'unknown';
    const statusClass = `${Math.floor(reply.statusCode / 100)}xx`;
    const key = `${request.method}|${route}|${statusClass}`;
    requestCounts.set(key, (requestCounts.get(key) || 0) + 1);
    durationSumSeconds += (reply.elapsedTime || 0) / 1000;
    durationCount += 1;
  });

  const livenessHandler = async (_request: FastifyRequest, reply: FastifyReply) => {
    return reply.status(200).send({
      status: 'ok',
      uptime: process.uptime(),
      framework: 'Fastify',
    });
  };

  // Public liveness probes (process up only, zero DB/dependency queries)
  fastify.get('/health', livenessHandler);
  fastify.get('/health/live', livenessHandler);

  // Internal readiness probe (checks DB + OmniSocket + optional Redis dependencies)
  fastify.get('/health/ready', async (request: FastifyRequest, reply: FastifyReply) => {
    if (!isAuthorizedInternalRequest(request)) {
      return reply.status(403).send({ success: false, message: 'Forbidden: internal probe only' });
    }

    const [database, realtime, redis] = await Promise.all([
      checkDatabase(),
      checkRealtime(),
      checks?.checkRedis ? checks.checkRedis() : Promise.resolve(undefined),
    ]);

    const redisRequiredAndFailed = config.deployment.mode === 'multi' && (!redis || !redis.ok);
    const isReady = database.ok && !redisRequiredAndFailed;

    return reply.status(isReady ? 200 : 503).send({
      status: isReady ? 'ready' : 'not_ready',
      mode: config.deployment.mode,
      timestamp: new Date().toISOString(),
      checks: {
        database,
        realtime,
        ...(redis ? { redis } : {}),
      },
    });
  });

  // Prometheus text exposition endpoint (for Prometheus scraper integration)
  fastify.get('/metrics', async (request: FastifyRequest, reply: FastifyReply) => {
    if (!isAuthorizedInternalRequest(request)) {
      return reply.status(403).send({ success: false, message: 'Forbidden: internal metrics only' });
    }

    const mem = process.memoryUsage();
    const lines: string[] = [
      '# HELP process_uptime_seconds Process uptime in seconds.',
      '# TYPE process_uptime_seconds gauge',
      `process_uptime_seconds ${process.uptime().toFixed(3)}`,
      '# HELP nodejs_heap_size_used_bytes Process heap space used in bytes.',
      '# TYPE nodejs_heap_size_used_bytes gauge',
      `nodejs_heap_size_used_bytes ${mem.heapUsed}`,
      '# HELP nodejs_heap_size_total_bytes Process heap space total in bytes.',
      '# TYPE nodejs_heap_size_total_bytes gauge',
      `nodejs_heap_size_total_bytes ${mem.heapTotal}`,
      '# HELP nodejs_resident_memory_bytes Resident set size in bytes.',
      '# TYPE nodejs_resident_memory_bytes gauge',
      `nodejs_resident_memory_bytes ${mem.rss}`,
      '# HELP http_requests_total Total number of HTTP requests handled.',
      '# TYPE http_requests_total counter',
    ];

    for (const [key, count] of requestCounts.entries()) {
      const [method, route, statusClass] = key.split('|');
      lines.push(
        `http_requests_total{method="${escapeLabelValue(method)}",route="${escapeLabelValue(route)}",status="${escapeLabelValue(statusClass)}"} ${count}`
      );
    }

    lines.push(
      '# HELP http_request_duration_seconds Total HTTP request handling duration.',
      '# TYPE http_request_duration_seconds summary',
      `http_request_duration_seconds_sum ${durationSumSeconds.toFixed(6)}`,
      `http_request_duration_seconds_count ${durationCount}`
    );

    return reply
      .header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
      .status(200)
      .send(`${lines.join('\n')}\n`);
  });
};
