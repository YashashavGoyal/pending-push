import { FastifyRequest, FastifyReply } from 'fastify';
import { PostService } from '../services/post.service.js';
import { NotFoundError, UnauthorizedError } from '../errors/app-error.js';
import { CreatePostInput, UpdatePostInput } from '../validators/post.validator.js';
import { PostFormat } from '../types/index.js';

export class PostController {
  constructor(private readonly postService: PostService) {}

  public create = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const userId = request.userId ?? null;
    const body = request.body as CreatePostInput;

    if (!userId && body.format !== 'confession') {
      throw new UnauthorizedError('Authentication required to publish in this space');
    }

    const post = await this.postService.createPost(userId, body);
    reply.status(201).send({
      success: true,
      message: 'Post Created Successfully',
      post,
    });
  };

  public update = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const userId = request.userId;
    const userRole = request.user?.role || 'user';
    const params = request.params as { id: string };
    const postId = params.id;

    if (!userId) {
      throw new UnauthorizedError('Unauthorized');
    }

    const body = request.body as UpdatePostInput;
    const updated = await this.postService.editPost(postId, userId, userRole, body);
    reply.status(200).send({
      success: true,
      message: 'Post Updated Successfully',
      post: updated,
      postData: updated,
      userId,
    });
  };

  public delete = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const userId = request.userId;
    const userRole = request.user?.role || 'user';
    const params = request.params as { id: string };
    const postId = params.id;

    if (!userId) {
      throw new UnauthorizedError('Unauthorized');
    }

    await this.postService.deletePost(postId, userId, userRole);
    reply.status(200).send({
      success: true,
      message: 'Post Deleted Successfully',
    });
  };

  public getMyPosts = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const userId = request.userId;
    if (!userId) {
      throw new UnauthorizedError('Unauthorized');
    }

    const query = (request.query as { limit?: number; cursor?: string }) || {};
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));
    const result = await this.postService.getUserPosts(userId, limit, query.cursor);
    reply.status(200).send({
      success: true,
      message: 'Posts Refreshed Successfully',
      posts: result.items,
      hasMore: result.hasMore,
      nextCursor: result.nextCursor,
    });
  };

  public getDrafts = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const userId = request.userId;
    if (!userId) {
      throw new UnauthorizedError('Unauthorized');
    }

    const query = (request.query as { limit?: number; cursor?: string }) || {};
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));
    const result = await this.postService.getAuthorDrafts(userId, limit, query.cursor);

    reply.status(200).send({
      success: true,
      message: 'Drafts fetched successfully',
      drafts: result.items,
      hasMore: result.hasMore,
      nextCursor: result.nextCursor,
    });
  };

  public publish = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const userId = request.userId;
    const userRole = request.user?.role || 'user';
    const params = request.params as { id: string };

    if (!userId) {
      throw new UnauthorizedError('Unauthorized');
    }

    const post = await this.postService.publishPost(params.id, userId, userRole);
    reply.status(200).send({
      success: true,
      message: 'Post Published Successfully',
      post,
    });
  };

  public unpublish = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const userId = request.userId;
    const userRole = request.user?.role || 'user';
    const params = request.params as { id: string };

    if (!userId) {
      throw new UnauthorizedError('Unauthorized');
    }

    const post = await this.postService.unpublishPost(params.id, userId, userRole);
    reply.status(200).send({
      success: true,
      message: 'Post Unpublished to Drafts Successfully',
      post,
    });
  };

  public getForEdit = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const userId = request.userId;
    const userRole = request.user?.role || 'user';
    const params = request.params as { id: string };

    if (!userId) {
      throw new UnauthorizedError('Unauthorized');
    }

    const post = await this.postService.getPostForEdit(params.id, userId, userRole);
    reply.status(200).send({
      success: true,
      post,
    });
  };

  public getFeed = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const query = (request.query as { limit?: number; cursor?: string; format?: PostFormat; authorId?: string; tag?: string }) || {};
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 10));

    const result = await this.postService.getFeed({
      limit,
      cursor: query.cursor,
      format: query.format,
      authorId: query.authorId,
      tag: query.tag,
    });
    reply.status(200).send({
      success: true,
      message: 'Posts Fetched Successfully',
      posts: result.items,
      hasMore: result.hasMore,
      nextCursor: result.nextCursor,
    });
  };

  public getSpaceFeed = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const params = request.params as { space: string };
    const query = (request.query as { limit?: number; cursor?: string }) || {};

    const spaceSlugToFormat: Record<string, PostFormat> = {
      articles: 'article',
      article: 'article',
      'dev-logs': 'dev_log',
      dev_log: 'dev_log',
      tutorials: 'tutorial',
      tutorial: 'tutorial',
      confessions: 'confession',
      confession: 'confession',
    };

    const format = spaceSlugToFormat[params.space.toLowerCase()];
    if (!format) {
      throw new NotFoundError(`Publishing space '${params.space}' not found`);
    }

    const limit = Math.min(50, Math.max(1, Number(query.limit) || 10));
    const result = await this.postService.getSpaceFeed(format, limit, query.cursor);
    reply.status(200).send({
      success: true,
      space: params.space,
      format,
      message: `Feed for ${params.space} fetched successfully`,
      posts: result.items,
      hasMore: result.hasMore,
      nextCursor: result.nextCursor,
    });
  };

  public getRandom = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const query = (request.query as { format?: PostFormat }) || {};
    const post = await this.postService.getRandomPost(query.format);

    reply.status(200).send({
      success: true,
      message: 'Random post selected successfully',
      post,
    });
  };

  public getBySlug = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const params = request.params as { slug: string };
    const post = await this.postService.getPostBySlug(params.slug);
    reply.status(200).send({
      success: true,
      message: 'Post Fetched Successfully',
      post,
    });
  };

  public report = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const params = request.params as { id: string };
    const body = request.body as { reason: string };
    const reporterId = request.userId ?? null;

    const report = await this.postService.reportPost(params.id, reporterId, body.reason);
    reply.status(201).send({
      success: true,
      message: 'Report submitted for moderator review',
      report,
    });
  };
}
