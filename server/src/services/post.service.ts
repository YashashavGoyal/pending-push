import { IPostRepository, FeedFilterQuery } from '../repositories/interfaces/post.repository.interface.js';
import { IReportRepository, PostReportItem } from '../repositories/interfaces/report.repository.interface.js';
import { CreatePostInput, UpdatePostInput } from '../validators/post.validator.js';
import { ForbiddenError, NotFoundError } from '../errors/app-error.js';
import { Post, PostWithAuthor, PostFormat, PaginatedResult } from '../types/index.js';

export class PostService {
  constructor(
    private readonly postRepository: IPostRepository,
    private readonly reportRepository?: IReportRepository
  ) {}

  public async createPost(authorId: string | null, input: CreatePostInput): Promise<Post> {
    const slug = this.generateSlug(input.title);
    const readingTimeMinutes = this.calculateReadingTime(input.content);
    const format = input.format || 'article';
    // Confessions are anonymous by default; unauthenticated submissions are always published confessions
    const isAnonymous = format === 'confession' || authorId === null ? true : (input.isAnonymous ?? false);

    const isGuest = authorId === null;
    const isPublished = isGuest ? true : (input.status ? input.status === 'published' : (input.published ?? true));
    const status = isGuest ? 'published' : (input.status || (isPublished ? 'published' : 'draft'));

    return this.postRepository.create({
      title: input.title,
      slug,
      content: input.content,
      summary: input.summary || this.generateSummary(input.content),
      coverImage: input.coverImage || null,
      format,
      isAnonymous,
      published: isPublished,
      status,
      tags: input.tags,
      readingTimeMinutes,
      authorId,
      config: input.config,
      metadata: input.metadata,
    });
  }

  private assertCanModify(
    post: Post,
    userId: string,
    userRole: 'user' | 'admin',
    message: string
  ): void {
    if ((post.authorId === null || post.authorId !== userId) && userRole !== 'admin') {
      throw new ForbiddenError(message);
    }
  }

  public async editPost(
    postId: string,
    userId: string,
    userRole: 'user' | 'admin',
    input: UpdatePostInput
  ): Promise<Post> {
    const post = await this.postRepository.findById(postId);
    if (!post) {
      throw new NotFoundError('Post not found');
    }

    this.assertCanModify(post, userId, userRole, 'You are not authorized to edit this post');

    let slug = post.slug;
    if (input.title && input.title !== post.title) {
      slug = this.generateSlug(input.title);
    }

    let readingTimeMinutes = post.readingTimeMinutes;
    if (input.content) {
      readingTimeMinutes = this.calculateReadingTime(input.content);
    }

    const targetFormat = input.format || post.format;
    const isAnonymous = targetFormat === 'confession' ? true : input.isAnonymous;

    const updated = await this.postRepository.update(postId, {
      ...input,
      ...(isAnonymous !== undefined ? { isAnonymous } : {}),
      slug,
      readingTimeMinutes,
    });

    if (!updated) {
      throw new NotFoundError('Post not found during update');
    }

    return updated;
  }

  public async publishPost(postId: string, userId: string, userRole: 'user' | 'admin'): Promise<Post> {
    const post = await this.postRepository.findById(postId);
    if (!post) {
      throw new NotFoundError('Post not found');
    }

    this.assertCanModify(post, userId, userRole, 'You are not authorized to publish this post');

    const published = await this.postRepository.publish(postId);
    if (!published) {
      throw new NotFoundError('Failed to publish post');
    }

    return published;
  }

  public async unpublishPost(postId: string, userId: string, userRole: 'user' | 'admin'): Promise<Post> {
    const post = await this.postRepository.findById(postId);
    if (!post) {
      throw new NotFoundError('Post not found');
    }

    this.assertCanModify(post, userId, userRole, 'You are not authorized to unpublish this post');

    const unpublished = await this.postRepository.unpublish(postId);
    if (!unpublished) {
      throw new NotFoundError('Failed to unpublish post');
    }

    return unpublished;
  }

  public async getAuthorDrafts(
    authorId: string,
    limit = 20,
    cursor?: string
  ): Promise<PaginatedResult<Post>> {
    return this.postRepository.findDraftsByAuthorId(authorId, { limit, cursor });
  }

  public async getPostForEdit(postId: string, userId: string, userRole: 'user' | 'admin'): Promise<Post> {
    const post = await this.postRepository.findById(postId);
    if (!post) {
      throw new NotFoundError('Post not found');
    }

    this.assertCanModify(post, userId, userRole, 'You are not authorized to view or edit this draft');

    return post;
  }

  public async deletePost(postId: string, userId: string, userRole: 'user' | 'admin'): Promise<void> {
    const post = await this.postRepository.findById(postId);
    if (!post) {
      throw new NotFoundError('Post not found');
    }

    this.assertCanModify(post, userId, userRole, 'You are not authorized to delete this post');

    await this.postRepository.deleteById(postId);
  }

  public async getPostBySlug(slug: string): Promise<PostWithAuthor> {
    const post = await this.postRepository.findBySlug(slug);
    if (!post) {
      throw new NotFoundError('Post not found');
    }

    // Increment views asynchronously in the background
    this.postRepository.incrementViews(post.id).catch((err) => {
      console.error('Failed to increment post views:', err);
    });

    return post;
  }

  public async getPostById(id: string): Promise<Post> {
    const post = await this.postRepository.findById(id);
    if (!post || !post.published) {
      throw new NotFoundError('Post not found');
    }
    return post;
  }

  public async getUserPosts(authorId: string, limit = 20, cursor?: string): Promise<PaginatedResult<Post>> {
    return this.postRepository.findByAuthorId(authorId, { limit, cursor });
  }

  public async getFeed(query?: FeedFilterQuery): Promise<PaginatedResult<PostWithAuthor>> {
    return this.postRepository.findFeed(query);
  }

  public async getSpaceFeed(format: PostFormat, limit = 10, cursor?: string): Promise<PaginatedResult<PostWithAuthor>> {
    return this.postRepository.findFeed({ format, limit, cursor });
  }

  public async getRandomPost(format?: PostFormat): Promise<PostWithAuthor> {
    const post = await this.postRepository.getRandomPost(format);
    if (!post) {
      throw new NotFoundError('No posts available to recommend');
    }
    return post;
  }

  public async reportPost(
    postId: string,
    reporterId: string | null,
    reason: string
  ): Promise<PostReportItem> {
    const post = await this.postRepository.findById(postId);
    if (!post || !post.published) {
      throw new NotFoundError('Post not found');
    }
    if (!this.reportRepository) {
      throw new Error('Report repository not configured');
    }
    return this.reportRepository.create({
      postId,
      reporterId,
      reason,
    });
  }

  private calculateReadingTime(text: string): number {
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    const wordsPerMinute = 200;
    return Math.max(1, Math.ceil(words / wordsPerMinute));
  }

  private generateSlug(title: string): string {
    const base = title
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const randomSuffix = Math.random().toString(36).substring(2, 8);
    return `${base || 'post'}-${randomSuffix}`;
  }

  private generateSummary(content: string): string {
    const plainText = content.replace(/<[^>]*>/g, '').replace(/[#*_`]/g, '').trim();
    return plainText.length > 160 ? `${plainText.substring(0, 157)}...` : plainText;
  }
}
