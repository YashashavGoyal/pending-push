import { FastifyInstance } from 'fastify';
import { ContactController } from '../controllers/contact.controller.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { contactSchema } from '../validators/contact.validator.js';
import { getSharedLimiter, ipRateLimitKey } from '../utils/rate-limit-keys.js';

export const registerContactRoutes = (fastify: FastifyInstance, contactController: ContactController): void => {
  const contactLimiter = getSharedLimiter(fastify, 'contact-send', {
    max: 5,
    timeWindow: '1 minute',
    keyGenerator: ipRateLimitKey,
  });

  fastify.post(
    '/send',
    {
      config: { rateLimit: false },
      preHandler: [contactLimiter, validateBody(contactSchema)],
      schema: {
        description: 'Send a contact inquiry or feedback',
        tags: ['Contact'],
      },
    },
    contactController.send
  );
};
