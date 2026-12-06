import { FastifyRequest, FastifyReply } from 'fastify';
import { RealtimeService } from '../services/realtime.service.js';
import { UnauthorizedError } from '../errors/app-error.js';

export class RealtimeController {
  constructor(private readonly realtimeService: RealtimeService) {}

  public getConfig = async (_request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const config = this.realtimeService.getPublicConfig();
    reply.status(200).send({
      success: true,
      data: config,
    });
  };

  public getHealth = async (_request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const health = await this.realtimeService.checkHealth();
    reply.status(200).send({
      success: true,
      data: health,
    });
  };

  public getToken = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const userId = request.userId;
    if (!userId) {
      throw new UnauthorizedError('Unauthorized');
    }

    const query = (request.query as { postId?: string }) || {};
    const allowedRooms = [`user:${userId}`];
    if (
      query.postId &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(query.postId)
    ) {
      allowedRooms.push(`post:${query.postId}`);
    }

    const tokenResponse = await this.realtimeService.getClientToken(userId, {
      role: request.user?.role,
      allowedRooms,
      canPublish: false,
    });

    reply.status(200).send({
      success: true,
      message: 'Realtime client token generated successfully',
      data: tokenResponse,
    });
  };
}
