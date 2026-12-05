import { FastifyRequest, FastifyReply } from 'fastify';
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { UnauthorizedError } from '../errors/app-error.js';
import { AuthPayload } from '../types/index.js';
import { IUserRepository } from '../repositories/interfaces/user.repository.interface.js';

declare module 'fastify' {
  interface FastifyInstance {
    userRepository?: IUserRepository;
  }
}

export const authPreHandler = async (request: FastifyRequest, _reply: FastifyReply): Promise<void> => {
  const authHeader = request.headers.authorization;

  if (!authHeader) {
    throw new UnauthorizedError('Authentication token missing');
  }

  const token = authHeader.replace(/^Bearer\s+/i, '').trim();

  try {
    const decoded = jwt.verify(token, config.jwtSecret) as AuthPayload & { id?: string; email?: string; isAdmin?: boolean };

    const userId = decoded.userId || decoded.id;
    if (!userId) {
      throw new UnauthorizedError('Invalid token payload');
    }

    let role = decoded.role || (decoded.isAdmin ? 'admin' : 'user');

    // Verify user is still active (not soft-deleted) and enforce current DB role
    const userRepo = request.server?.userRepository;
    if (userRepo) {
      const user = await userRepo.findById(userId);
      if (!user) {
        throw new UnauthorizedError('User account no longer active');
      }
      role = user.role;
    }

    request.user = { userId, role };
    request.userId = userId;
    request.token = token;
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      throw error;
    }
    throw new UnauthorizedError('Invalid or expired authentication token');
  }
};

export const optionalAuthPreHandler = async (request: FastifyRequest, _reply: FastifyReply): Promise<void> => {
  const authHeader = request.headers.authorization;
  if (!authHeader) return;

  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) return;

  try {
    const decoded = jwt.verify(token, config.jwtSecret) as AuthPayload & { id?: string; email?: string; isAdmin?: boolean };
    const userId = decoded.userId || decoded.id;
    if (!userId) return;

    let role = decoded.role || (decoded.isAdmin ? 'admin' : 'user');
    const userRepo = request.server?.userRepository;
    if (userRepo) {
      const user = await userRepo.findById(userId);
      if (!user) return;
      role = user.role;
    }

    request.user = { userId, role };
    request.userId = userId;
    request.token = token;
  } catch {
    // Ignore token errors on optional auth routes
  }
};
