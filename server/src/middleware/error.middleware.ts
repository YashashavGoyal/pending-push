import { FastifyError, FastifyRequest, FastifyReply } from 'fastify';
import { AppError } from '../errors/app-error.js';
import { config } from '../config/env.js';

export const errorHandler = (
  error: FastifyError | AppError | Error,
  _request: FastifyRequest,
  reply: FastifyReply
): void => {
  if (error instanceof AppError) {
    reply.status(error.statusCode).send({
      success: false,
      message: error.message,
      ...(error.details ? { error: { details: error.details } } : {}),
      description: error.message,
    });
    return;
  }

  // Fastify internal validation error
  if ('validation' in error && error.validation) {
    reply.status(400).send({
      success: false,
      message: error.message,
      description: error.message,
    });
    return;
  }

  // Preserve 4xx status codes from Fastify & plugins (e.g. 429 rate-limit, 400 empty JSON body, 413 payload too large)
  const statusCode =
    'statusCode' in error && typeof error.statusCode === 'number'
      ? error.statusCode
      : 500;

  if (statusCode >= 400 && statusCode < 500) {
    reply.status(statusCode).send({
      success: false,
      message: error.message || 'Bad Request',
      description: error.message || 'Bad Request',
    });
    return;
  }

  console.error('Unhandled Fastify Server Error:', error);

  reply.status(500).send({
    success: false,
    message: 'Internal Server Error',
    ...(config.nodeEnv === 'development' ? { error: { details: error.message, stack: error.stack } } : {}),
    description: 'Internal Server Error',
  });
};
