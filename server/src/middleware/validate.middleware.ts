import { FastifyRequest, FastifyReply } from 'fastify';
import { ZodSchema, ZodError } from 'zod';
import { ValidationError } from '../errors/app-error.js';

const formatZodError = (error: ZodError, fallbackLabel: string): ValidationError => {
  const firstIssue = error.issues[0];
  const errorMessage = firstIssue
    ? `${firstIssue.path.join('.') || fallbackLabel}: ${firstIssue.message}`
    : 'Validation error';
  return new ValidationError(errorMessage, error.flatten().fieldErrors);
};

export const validateBody = (schema: ZodSchema) => {
  return async (request: FastifyRequest, _reply: FastifyReply): Promise<void> => {
    try {
      request.body = await schema.parseAsync(request.body);
    } catch (error) {
      if (error instanceof ZodError) {
        throw formatZodError(error, 'field');
      }
      throw error;
    }
  };
};

export const validateParams = (schema: ZodSchema) => {
  return async (request: FastifyRequest, _reply: FastifyReply): Promise<void> => {
    try {
      request.params = await schema.parseAsync(request.params);
    } catch (error) {
      if (error instanceof ZodError) {
        throw formatZodError(error, 'param');
      }
      throw error;
    }
  };
};

export const validateQuery = (schema: ZodSchema) => {
  return async (request: FastifyRequest, _reply: FastifyReply): Promise<void> => {
    try {
      request.query = await schema.parseAsync(request.query);
    } catch (error) {
      if (error instanceof ZodError) {
        throw formatZodError(error, 'query');
      }
      throw error;
    }
  };
};
