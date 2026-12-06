import { describe, it, expect, afterEach } from 'vitest';
import { FastifyInstance } from 'fastify';
import { createApp } from '../src/app.js';
import { MockUserRepository } from './mocks/mock-user.repository.js';
import { MockSessionRepository } from './mocks/mock-session.repository.js';
import { MockPostRepository } from './mocks/mock-post.repository.js';
import { MockContactRepository } from './mocks/mock-contact.repository.js';

describe('Observability Endpoints (/health/live, /health/ready, /metrics)', () => {
  let app: FastifyInstance;

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  it('serves lightweight liveness on /health and /health/live without querying dependencies', async () => {
    let dbCalled = false;
    app = await createApp({
      userRepository: new MockUserRepository(),
      sessionRepository: new MockSessionRepository(),
      postRepository: new MockPostRepository(),
      contactRepository: new MockContactRepository(),
      observabilityChecks: {
        checkDatabase: async () => {
          dbCalled = true;
          return { ok: true, latencyMs: 1 };
        },
        checkRealtime: async () => ({ ok: true, latencyMs: 1 }),
      },
    });
    await app.ready();

    const healthRes = await app.inject({ method: 'GET', url: '/health' });
    const liveRes = await app.inject({ method: 'GET', url: '/health/live' });

    expect(healthRes.statusCode).toBe(200);
    expect(liveRes.statusCode).toBe(200);
    expect(JSON.parse(liveRes.body).status).toBe('ok');
    expect(dbCalled).toBe(false);
  });

  it('reports 200 ready when database is healthy and 503 not_ready when database fails', async () => {
    let dbOk = true;
    app = await createApp({
      userRepository: new MockUserRepository(),
      sessionRepository: new MockSessionRepository(),
      postRepository: new MockPostRepository(),
      contactRepository: new MockContactRepository(),
      observabilityChecks: {
        checkDatabase: async () =>
          dbOk
            ? { ok: true, latencyMs: 3 }
            : { ok: false, latencyMs: 5, error: 'Connection refused' },
        checkRealtime: async () => ({ ok: false, latencyMs: 10, error: 'Cold start' }),
      },
    });
    await app.ready();

    const readyRes = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(readyRes.statusCode).toBe(200);
    const readyBody = JSON.parse(readyRes.body);
    expect(readyBody.status).toBe('ready');
    expect(readyBody.checks.database.ok).toBe(true);
    expect(readyBody.checks.realtime.ok).toBe(false);

    dbOk = false;
    const failRes = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(failRes.statusCode).toBe(503);
    expect(JSON.parse(failRes.body).status).toBe('not_ready');
  });

  it('exposes Prometheus-compatible metrics on /metrics and records request counts', async () => {
    app = await createApp({
      userRepository: new MockUserRepository(),
      sessionRepository: new MockSessionRepository(),
      postRepository: new MockPostRepository(),
      contactRepository: new MockContactRepository(),
      observabilityChecks: {
        checkDatabase: async () => ({ ok: true, latencyMs: 1 }),
        checkRealtime: async () => ({ ok: true, latencyMs: 1 }),
      },
    });
    await app.ready();

    await app.inject({ method: 'GET', url: '/health/live' });
    const metricsRes = await app.inject({ method: 'GET', url: '/metrics' });

    expect(metricsRes.statusCode).toBe(200);
    expect(metricsRes.headers['content-type']).toContain('text/plain');
    expect(metricsRes.body).toContain('# TYPE http_requests_total counter');
    expect(metricsRes.body).toContain('http_requests_total{method="GET",route="/health/live",status="2xx"} 1');
    expect(metricsRes.body).toContain('process_uptime_seconds');
  });
});
