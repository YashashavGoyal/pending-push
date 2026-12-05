import { FastifyInstance } from 'fastify';
import { AdminController } from '../controllers/admin.controller.js';
import { authPreHandler } from '../middleware/auth.middleware.js';
import { adminPreHandler } from '../middleware/admin.middleware.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.middleware.js';
import { adminLoginSchema } from '../validators/auth.validator.js';
import { uuidIdParamSchema, paginationQuerySchema, resolveReportSchema } from '../validators/post.validator.js';
import { getSharedLimiter, ipRateLimitKey } from '../utils/rate-limit-keys.js';

export const registerAdminRoutes = (fastify: FastifyInstance, adminController: AdminController): void => {
  const adminLoginLimiter = getSharedLimiter(fastify, 'admin-login', {
    max: 5,
    timeWindow: '1 minute',
    keyGenerator: ipRateLimitKey,
  });

  fastify.post(
    '/login',
    {
      config: { rateLimit: false },
      preHandler: [adminLoginLimiter, validateBody(adminLoginSchema)],
      schema: {
        description: 'Admin login',
        tags: ['Admin'],
      },
    },
    adminController.login
  );

  fastify.get(
    '/users',
    {
      preHandler: [authPreHandler, adminPreHandler, validateQuery(paginationQuerySchema)],
      schema: {
        description: 'Get all registered users',
        tags: ['Admin'],
      },
    },
    adminController.getUsers
  );

  fastify.delete(
    '/:id/delete/user',
    {
      preHandler: [authPreHandler, adminPreHandler, validateParams(uuidIdParamSchema)],
      schema: {
        description: 'Delete user by ID',
        tags: ['Admin'],
      },
    },
    adminController.deleteUser
  );

  fastify.get(
    '/:id/posts',
    {
      preHandler: [authPreHandler, adminPreHandler, validateParams(uuidIdParamSchema), validateQuery(paginationQuerySchema)],
      schema: {
        description: 'Get all posts written by specific user (Admin only)',
        tags: ['Admin'],
      },
    },
    adminController.getUserPosts
  );

  fastify.get(
    '/posts',
    {
      preHandler: [authPreHandler, adminPreHandler, validateQuery(paginationQuerySchema)],
      schema: {
        description: 'Get all platform posts',
        tags: ['Admin'],
      },
    },
    adminController.getPosts
  );

  fastify.get(
    '/contacts',
    {
      preHandler: [authPreHandler, adminPreHandler, validateQuery(paginationQuerySchema)],
      schema: {
        description: 'Get all contact messages',
        tags: ['Admin'],
      },
    },
    adminController.getContacts
  );

  fastify.delete(
    '/:id/delete/msg',
    {
      preHandler: [authPreHandler, adminPreHandler, validateParams(uuidIdParamSchema)],
      schema: {
        description: 'Delete contact message by ID',
        tags: ['Admin'],
      },
    },
    adminController.deleteContact
  );

  fastify.post(
    '/maintenance/cleanup-sessions',
    {
      preHandler: [authPreHandler, adminPreHandler],
      schema: {
        description: 'Prune expired and old revoked sessions',
        tags: ['Admin', 'Maintenance'],
      },
    },
    adminController.cleanupSessions
  );

  fastify.get(
    '/reports',
    {
      preHandler: [authPreHandler, adminPreHandler, validateQuery(paginationQuerySchema)],
      schema: {
        description: 'List pending flagged posts and confessions for moderation',
        tags: ['Admin', 'Moderation'],
      },
    },
    adminController.getReports
  );

  fastify.post(
    '/reports/:id/resolve',
    {
      preHandler: [authPreHandler, adminPreHandler, validateParams(uuidIdParamSchema), validateBody(resolveReportSchema)],
      schema: {
        description: 'Resolve a moderation report by dismissing or redacting the post',
        tags: ['Admin', 'Moderation'],
      },
    },
    adminController.resolveReport
  );
};
