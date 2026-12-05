import { FastifyInstance } from 'fastify';
import { PostController } from '../controllers/post.controller.js';
import { authPreHandler, optionalAuthPreHandler } from '../middleware/auth.middleware.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.middleware.js';
import { getSharedLimiter, ipRateLimitKey, userRateLimitKey } from '../utils/rate-limit-keys.js';
import {
  createPostSchema,
  updatePostSchema,
  postIdParamSchema,
  feedQuerySchema,
  paginationQuerySchema,
  randomQuerySchema,
  reportPostSchema,
} from '../validators/post.validator.js';

export const registerPostRoutes = (fastify: FastifyInstance, postController: PostController): void => {
  const createPostLimiter = getSharedLimiter(fastify, 'post-create', {
    max: 4,
    timeWindow: '10 minutes',
    keyGenerator: userRateLimitKey,
  });
  const reportPostLimiter = getSharedLimiter(fastify, 'post-report', {
    max: 10,
    timeWindow: '5 minutes',
    keyGenerator: ipRateLimitKey,
  });

  // Author Drafts (Placed before parametric routes)
  fastify.get(
    '/drafts',
    {
      preHandler: [authPreHandler, validateQuery(paginationQuerySchema)],
      schema: {
        description: 'Get all draft posts for authenticated author',
        tags: ['Posts', 'Author Studio'],
      },
    },
    postController.getDrafts
  );

  fastify.post(
    '/new',
    {
      config: { rateLimit: false },
      preHandler: [createPostLimiter, optionalAuthPreHandler, validateBody(createPostSchema)],
      schema: {
        description: 'Create a new blog post, draft, or anonymous confession',
        tags: ['Posts', 'Author Studio'],
      },
    },
    postController.create
  );

  fastify.post(
    '/',
    {
      config: { rateLimit: false },
      preHandler: [createPostLimiter, optionalAuthPreHandler, validateBody(createPostSchema)],
      schema: {
        description: 'Create a new blog post, draft, or anonymous confession (RESTful)',
        tags: ['Posts', 'Author Studio'],
      },
    },
    postController.create
  );

  fastify.post(
    '/:id/publish',
    {
      preHandler: [authPreHandler, validateParams(postIdParamSchema)],
      schema: {
        description: 'Publish an existing draft post',
        tags: ['Posts', 'Author Studio'],
      },
    },
    postController.publish
  );

  fastify.post(
    '/:id/unpublish',
    {
      preHandler: [authPreHandler, validateParams(postIdParamSchema)],
      schema: {
        description: 'Unpublish a post back to draft',
        tags: ['Posts', 'Author Studio'],
      },
    },
    postController.unpublish
  );

  fastify.get(
    '/:id/edit',
    {
      preHandler: [authPreHandler, validateParams(postIdParamSchema)],
      schema: {
        description: 'Fetch post/draft for author studio editing',
        tags: ['Posts', 'Author Studio'],
      },
    },
    postController.getForEdit
  );

  fastify.put(
    '/:id',
    {
      preHandler: [authPreHandler, validateParams(postIdParamSchema), validateBody(updatePostSchema)],
      schema: {
        description: 'Update an existing blog post or draft (RESTful PUT)',
        tags: ['Posts', 'Author Studio'],
      },
    },
    postController.update
  );

  fastify.patch(
    '/:id',
    {
      preHandler: [authPreHandler, validateParams(postIdParamSchema), validateBody(updatePostSchema)],
      schema: {
        description: 'Update an existing blog post or draft (RESTful PATCH)',
        tags: ['Posts', 'Author Studio'],
      },
    },
    postController.update
  );

  fastify.patch(
    '/:id/edit',
    {
      preHandler: [authPreHandler, validateParams(postIdParamSchema), validateBody(updatePostSchema)],
      schema: {
        description: 'Edit an existing blog post (legacy)',
        tags: ['Posts'],
      },
    },
    postController.update
  );

  fastify.delete(
    '/:id',
    {
      preHandler: [authPreHandler, validateParams(postIdParamSchema)],
      schema: {
        description: 'Delete a blog post (RESTful)',
        tags: ['Posts', 'Author Studio'],
      },
    },
    postController.delete
  );

  fastify.delete(
    '/:id/delete',
    {
      preHandler: [authPreHandler, validateParams(postIdParamSchema)],
      schema: {
        description: 'Delete a blog post (legacy)',
        tags: ['Posts'],
      },
    },
    postController.delete
  );

  fastify.get(
    '/read',
    {
      preHandler: [authPreHandler, validateQuery(paginationQuerySchema)],
      schema: {
        description: 'Get all posts by authenticated user',
        tags: ['Posts'],
      },
    },
    postController.getMyPosts
  );

  fastify.get(
    '/page/:num',
    {
      preHandler: validateQuery(feedQuerySchema),
      schema: {
        description: 'Get paginated feed of posts',
        tags: ['Posts'],
      },
    },
    postController.getFeed
  );

  fastify.get(
    '/feed',
    {
      preHandler: validateQuery(feedQuerySchema),
      schema: {
        description: 'Get blog post feed (optional ?format=article|dev_log|tutorial|confession)',
        tags: ['Posts'],
      },
    },
    postController.getFeed
  );

  fastify.get(
    '/',
    {
      preHandler: validateQuery(feedQuerySchema),
      schema: {
        description: 'Get platform post feed with format filters',
        tags: ['Posts'],
      },
    },
    postController.getFeed
  );

  fastify.get(
    '/spaces/:space',
    {
      preHandler: validateQuery(paginationQuerySchema),
      schema: {
        description: 'Get dedicated space feed (articles, dev-logs, tutorials, confessions)',
        tags: ['Posts', 'Spaces'],
      },
    },
    postController.getSpaceFeed
  );

  fastify.get(
    '/random',
    {
      preHandler: validateQuery(randomQuerySchema),
      schema: {
        description: 'Get a random post for the Surprise Me reader',
        tags: ['Posts'],
      },
    },
    postController.getRandom
  );

  fastify.get(
    '/slug/:slug',
    {
      schema: {
        description: 'Get single post by SEO slug',
        tags: ['Posts'],
      },
    },
    postController.getBySlug
  );

  fastify.post(
    '/:id/report',
    {
      config: { rateLimit: false },
      preHandler: [reportPostLimiter, optionalAuthPreHandler, validateParams(postIdParamSchema), validateBody(reportPostSchema)],
      schema: {
        description: 'Flag a published post or confession for moderation review',
        tags: ['Posts', 'Moderation'],
      },
    },
    postController.report
  );
};
