import { FastifyInstance } from 'fastify';
import { TagController } from '../controllers/tag.controller.js';
import { validateQuery } from '../middleware/validate.middleware.js';
import { paginationQuerySchema } from '../validators/post.validator.js';

export const registerTagRoutes = (
  fastify: FastifyInstance,
  controller: TagController
): void => {
  fastify.get(
    '/',
    {
      preHandler: validateQuery(paginationQuerySchema),
      schema: {
        description: 'Get list of popular tags with story counts',
        tags: ['Tags & Taxonomy'],
      },
    },
    controller.getTags
  );

  fastify.get(
    '/:slug',
    {
      schema: {
        description: 'Get tag details by slug',
        tags: ['Tags & Taxonomy'],
      },
    },
    controller.getTag
  );

  fastify.get(
    '/:slug/posts',
    {
      preHandler: validateQuery(paginationQuerySchema),
      schema: {
        description: 'Get published stories associated with a specific tag',
        tags: ['Tags & Taxonomy', 'Posts'],
      },
    },
    controller.getPostsByTag
  );
};
