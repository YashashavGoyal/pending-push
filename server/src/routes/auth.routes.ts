import { FastifyInstance } from 'fastify';
import { AuthController } from '../controllers/auth.controller.js';
import { authPreHandler } from '../middleware/auth.middleware.js';
import { validateBody, validateParams } from '../middleware/validate.middleware.js';
import { registerSchema, loginSchema, forgotPasswordSchema, resetPasswordSchema } from '../validators/auth.validator.js';
import { uuidIdParamSchema } from '../validators/post.validator.js';
import { getSharedLimiter, ipRateLimitKey } from '../utils/rate-limit-keys.js';

export const registerAuthRoutes = (fastify: FastifyInstance, authController: AuthController): void => {
  const registerLimiter = getSharedLimiter(fastify, 'auth-register', {
    max: 10,
    timeWindow: '1 minute',
    keyGenerator: ipRateLimitKey,
  });
  const loginLimiter = getSharedLimiter(fastify, 'auth-login', {
    max: 5,
    timeWindow: '1 minute',
    keyGenerator: ipRateLimitKey,
  });
  const refreshLimiter = getSharedLimiter(fastify, 'auth-refresh', {
    max: 20,
    timeWindow: '5 minutes',
    keyGenerator: ipRateLimitKey,
  });
  const forgotLimiter = getSharedLimiter(fastify, 'auth-forgot', {
    max: 3,
    timeWindow: '5 minutes',
    keyGenerator: ipRateLimitKey,
  });
  const resetLimiter = getSharedLimiter(fastify, 'auth-reset', {
    max: 5,
    timeWindow: '5 minutes',
    keyGenerator: ipRateLimitKey,
  });

  fastify.post(
    '/register',
    {
      config: { rateLimit: false },
      preHandler: [registerLimiter, validateBody(registerSchema)],
      schema: {
        description: 'Register a new user account with initial session',
        tags: ['Authentication'],
      },
    },
    authController.register
  );

  fastify.post(
    '/login',
    {
      config: { rateLimit: false },
      preHandler: [loginLimiter, validateBody(loginSchema)],
      schema: {
        description: 'Login with email and password, establishing an active session',
        tags: ['Authentication'],
      },
    },
    authController.login
  );

  fastify.post(
    '/refresh',
    {
      config: { rateLimit: false },
      preHandler: refreshLimiter,
      schema: {
        description: 'Refresh Access Token using Refresh Token Rotation (RTR)',
        tags: ['Authentication'],
      },
    },
    authController.refresh
  );

  fastify.post(
    '/logout',
    {
      schema: {
        description: 'Logout and revoke the active refresh token session',
        tags: ['Authentication'],
      },
    },
    authController.logout
  );

  fastify.post(
    '/forgot-password',
    {
      config: { rateLimit: false },
      preHandler: [forgotLimiter, validateBody(forgotPasswordSchema)],
      schema: {
        description: 'Send a password reset link if an account exists for the given email',
        tags: ['Authentication'],
      },
    },
    authController.forgotPassword
  );

  fastify.post(
    '/reset-password',
    {
      config: { rateLimit: false },
      preHandler: [resetLimiter, validateBody(resetPasswordSchema)],
      schema: {
        description: 'Reset password using a one-time reset token',
        tags: ['Authentication'],
      },
    },
    authController.resetPassword
  );

  fastify.get(
    '/user/info',
    {
      preHandler: authPreHandler,
      schema: {
        description: 'Get current user profile',
        tags: ['Authentication'],
      },
    },
    authController.getMe
  );

  fastify.get(
    '/me',
    {
      preHandler: authPreHandler,
      schema: {
        description: 'Get current user profile (alias)',
        tags: ['Authentication'],
      },
    },
    authController.getMe
  );

  // Active Sessions & Device Management
  fastify.get(
    '/sessions',
    {
      preHandler: authPreHandler,
      schema: {
        description: 'List all active devices and sessions for current user',
        tags: ['Sessions & Security'],
      },
    },
    authController.getSessions
  );

  fastify.delete(
    '/sessions/:id',
    {
      preHandler: [authPreHandler, validateParams(uuidIdParamSchema)],
      schema: {
        description: 'Revoke and log out a specific remote device session',
        tags: ['Sessions & Security'],
      },
    },
    authController.revokeSession
  );

  fastify.delete(
    '/sessions/other',
    {
      preHandler: authPreHandler,
      schema: {
        description: 'Log out from all other active sessions except the current device',
        tags: ['Sessions & Security'],
      },
    },
    authController.revokeOtherSessions
  );
};
