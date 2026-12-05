import { FastifyInstance } from 'fastify';
import { InteractionController } from '../controllers/interaction.controller.js';
import { authPreHandler, optionalAuthPreHandler } from '../middleware/auth.middleware.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.middleware.js';
import { clapSchema, createCommentSchema, interactionStatusQuerySchema } from '../validators/interaction.validator.js';
import { uuidIdParamSchema, paginationQuerySchema } from '../validators/post.validator.js';

export const registerInteractionRoutes = (
  fastify: FastifyInstance,
  controller: InteractionController
): void => {
  fastify.get(
    '/interactions/status',
    {
      preHandler: [authPreHandler, validateQuery(interactionStatusQuerySchema)],
      schema: {
        description: 'Get per-user claps, bookmark, and follow state for posts/author',
        tags: ['Interactions & Social'],
      },
    },
    controller.getInteractionsStatus
  );

  // Claps
  fastify.post(
    '/posts/:id/clap',
    {
      preHandler: [authPreHandler, validateParams(uuidIdParamSchema), validateBody(clapSchema)],
      schema: {
        description: 'Clap on a post (Medium-style, up to 50 claps per user)',
        tags: ['Interactions & Social'],
      },
    },
    controller.clap
  );

  fastify.get(
    '/posts/:id/clap',
    {
      preHandler: [authPreHandler, validateParams(uuidIdParamSchema)],
      schema: {
        description: 'Get authenticated user claps on this post',
        tags: ['Interactions & Social'],
      },
    },
    controller.getUserClaps
  );

  // Bookmarks
  fastify.post(
    '/posts/:id/bookmark',
    {
      preHandler: [authPreHandler, validateParams(uuidIdParamSchema)],
      schema: {
        description: 'Toggle bookmark / save story for authenticated user',
        tags: ['Interactions & Social'],
      },
    },
    controller.toggleBookmark
  );

  fastify.get(
    '/bookmarks',
    {
      preHandler: [authPreHandler, validateQuery(paginationQuerySchema)],
      schema: {
        description: 'Get authenticated user reading list bookmarks',
        tags: ['Interactions & Social'],
      },
    },
    controller.getMyBookmarks
  );

  fastify.get(
    '/users/:id/bookmarks',
    {
      preHandler: [optionalAuthPreHandler, validateQuery(paginationQuerySchema)],
      schema: {
        description: 'Get public reading list for user (if permitted by privacy settings)',
        tags: ['Interactions & Social'],
      },
    },
    controller.getUserBookmarks
  );

  // Follows
  fastify.post(
    '/users/:id/follow',
    {
      preHandler: authPreHandler,
      schema: {
        description: 'Follow or unfollow an author',
        tags: ['Interactions & Social'],
      },
    },
    controller.toggleFollow
  );

  fastify.get(
    '/users/:id/followers',
    {
      preHandler: [optionalAuthPreHandler, validateQuery(paginationQuerySchema)],
      schema: {
        description: 'Get followers for an author (privacy-aware)',
        tags: ['Interactions & Social'],
      },
    },
    controller.getFollowers
  );

  fastify.get(
    '/users/:id/following',
    {
      preHandler: [optionalAuthPreHandler, validateQuery(paginationQuerySchema)],
      schema: {
        description: 'Get following list for an author (privacy-aware)',
        tags: ['Interactions & Social'],
      },
    },
    controller.getFollowing
  );

  fastify.get(
    '/posts/feed/following',
    {
      preHandler: [authPreHandler, validateQuery(paginationQuerySchema)],
      schema: {
        description: 'Get personalized story feed from authors the user follows',
        tags: ['Interactions & Social'],
      },
    },
    controller.getFollowingFeed
  );

  // Comments
  fastify.post(
    '/posts/:id/comments',
    {
      preHandler: [authPreHandler, validateParams(uuidIdParamSchema), validateBody(createCommentSchema)],
      schema: {
        description: 'Add comment or nested reply to a post',
        tags: ['Interactions & Social'],
      },
    },
    controller.addComment
  );

  fastify.get(
    '/posts/:id/comments',
    {
      preHandler: validateParams(uuidIdParamSchema),
      schema: {
        description: 'Get hierarchical threaded comments for a post',
        tags: ['Interactions & Social'],
      },
    },
    controller.getComments
  );

  fastify.delete(
    '/comments/:id',
    {
      preHandler: [authPreHandler, validateParams(uuidIdParamSchema)],
      schema: {
        description: 'Delete a comment (author or admin)',
        tags: ['Interactions & Social'],
      },
    },
    controller.deleteComment
  );
};
