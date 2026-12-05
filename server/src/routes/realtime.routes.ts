import { FastifyInstance } from 'fastify';
import { RealtimeController } from '../controllers/realtime.controller.js';
import { authPreHandler } from '../middleware/auth.middleware.js';
import { getSharedLimiter, ipRateLimitKey, userRateLimitKey } from '../utils/rate-limit-keys.js';

export const registerRealtimeRoutes = (
  fastify: FastifyInstance,
  realtimeController: RealtimeController
): void => {
  const healthLimiter = getSharedLimiter(fastify, 'realtime-health', {
    max: 20,
    timeWindow: '1 minute',
    keyGenerator: ipRateLimitKey,
  });
  const tokenLimiter = getSharedLimiter(fastify, 'realtime-token', {
    max: 20,
    timeWindow: '1 minute',
    keyGenerator: userRateLimitKey,
  });

  fastify.get(
    '/config',
    {
      schema: {
        description: 'Get public realtime connection configuration without master credentials',
        tags: ['Realtime'],
      },
    },
    realtimeController.getConfig
  );

  fastify.get(
    '/health',
    {
      config: { rateLimit: false },
      preHandler: healthLimiter,
      schema: {
        description: 'Check health and cold-start liveness of OmniSocket server',
        tags: ['Realtime'],
      },
    },
    realtimeController.getHealth
  );

  fastify.get(
    '/token',
    {
      config: { rateLimit: false },
      preHandler: [tokenLimiter, authPreHandler],
      schema: {
        description: 'Mint an ephemeral client connection token for authenticated user',
        tags: ['Realtime'],
      },
    },
    realtimeController.getToken
  );
};
