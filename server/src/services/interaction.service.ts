import { IInteractionRepository } from '../repositories/interfaces/interaction.repository.interface.js';
import { IPostRepository } from '../repositories/interfaces/post.repository.interface.js';
import { IUserRepository } from '../repositories/interfaces/user.repository.interface.js';
import { RealtimeService } from './realtime.service.js';
import { NotFoundError, BadRequestError, ForbiddenError } from '../errors/app-error.js';
import {
  ClapResult,
  CommentItem,
  PostWithAuthor,
  User,
  UserPublicProfile,
  PaginatedQuery,
  PaginatedResult,
} from '../types/index.js';
import { CreateCommentInput } from '../validators/interaction.validator.js';

export class InteractionService {
  constructor(
    private readonly interactionRepository: IInteractionRepository,
    private readonly postRepository: IPostRepository,
    private readonly userRepository: IUserRepository,
    private readonly realtimeService?: RealtimeService
  ) {}

  // ================= CLAPS =================
  public async clapPost(postId: string, userId: string, increment = 1): Promise<ClapResult> {
    const post = await this.postRepository.findById(postId);
    if (!post || !post.published) {
      throw new NotFoundError('Post not found');
    }

    const isConfession = post.format === 'confession';
    const maxClaps = isConfession ? 1 : 50;
    const result = await this.interactionRepository.clap(postId, userId, increment, maxClaps, isConfession);

    if (this.realtimeService) {
      this.realtimeService
        .broadcastToPost(postId, 'post:clap', {
          postId,
          increment,
          totalClaps: result.totalClaps,
          userClaps: result.userClaps,
          userId,
        })
        .catch(() => {});
    }

    return result;
  }

  public async getUserClaps(postId: string, userId: string): Promise<number> {
    return this.interactionRepository.getUserClaps(postId, userId);
  }

  public async getUserInteractionsStatus(
    userId: string,
    postIds: string[],
    authorIdentifier?: string
  ) {
    let resolvedAuthorId: string | undefined;
    if (authorIdentifier) {
      try {
        const targetUser = await this.resolveUser(authorIdentifier);
        resolvedAuthorId = targetUser.id;
      } catch {
        resolvedAuthorId = undefined;
      }
    }

    return this.interactionRepository.getUserInteractionsForPosts(userId, postIds, resolvedAuthorId);
  }

  // ================= BOOKMARKS =================
  public async toggleBookmark(postId: string, userId: string): Promise<{ bookmarked: boolean }> {
    const post = await this.postRepository.findById(postId);
    if (!post || !post.published) {
      throw new NotFoundError('Post not found');
    }

    const bookmarked = await this.interactionRepository.toggleBookmark(postId, userId);
    return { bookmarked };
  }

  public async isBookmarked(postId: string, userId: string): Promise<boolean> {
    return this.interactionRepository.isBookmarked(postId, userId);
  }

  private async resolveUser(identifier: string) {
    let user: User | null = null;
    try {
      user = await this.userRepository.findById(identifier);
    } catch {
      // Catch potential DB syntax error if identifier is not a valid UUID
      user = null;
    }

    if (!user) {
      user = await this.userRepository.findByUsername(identifier);
    }

    if (!user) {
      throw new NotFoundError('User not found');
    }
    return user;
  }

  public async getUserBookmarks(
    targetUserId: string,
    requesterUserId?: string,
    pagination?: PaginatedQuery
  ): Promise<PaginatedResult<PostWithAuthor>> {
    const targetUser = await this.resolveUser(targetUserId);

    const isOwner = Boolean(requesterUserId && requesterUserId === targetUser.id);

    // Privacy guard: verify if reading list is visible to the requester
    if (!isOwner && !targetUser.config.privacy.showReadingList) {
      throw new ForbiddenError('This user has set their reading list to private');
    }

    return this.interactionRepository.getUserBookmarks(targetUser.id, pagination);
  }

  // ================= FOLLOWS =================
  public async toggleFollow(followerId: string, followingId: string): Promise<{ following: boolean }> {
    if (followerId === followingId) {
      throw new BadRequestError('You cannot follow yourself');
    }

    const targetUser = await this.resolveUser(followingId);

    if (followerId === targetUser.id) {
      throw new BadRequestError('You cannot follow yourself');
    }

    const following = await this.interactionRepository.toggleFollow(followerId, targetUser.id);

    if (following && this.realtimeService) {
      this.realtimeService
        .notifyUser(targetUser.id, 'user:notification', {
          type: 'follow',
          actorId: followerId,
        })
        .catch(() => {});
    }

    return { following };
  }

  public async isFollowing(followerId: string, followingId: string): Promise<boolean> {
    let targetId = followingId;
    try {
      const user = await this.userRepository.findById(followingId);
      if (user) {
        targetId = user.id;
      } else {
        const byUsername = await this.userRepository.findByUsername(followingId);
        if (byUsername) targetId = byUsername.id;
      }
    } catch {
      const byUsername = await this.userRepository.findByUsername(followingId);
      if (byUsername) targetId = byUsername.id;
    }
    return this.interactionRepository.isFollowing(followerId, targetId);
  }

  public async getFollowers(
    targetUserId: string,
    requesterUserId?: string,
    pagination?: PaginatedQuery
  ): Promise<PaginatedResult<UserPublicProfile>> {
    const targetUser = await this.resolveUser(targetUserId);

    const isOwner = Boolean(requesterUserId && requesterUserId === targetUser.id);
    if (!isOwner && !targetUser.config.privacy.showFollowersList) {
      throw new ForbiddenError('This user has set their followers list to private');
    }

    return this.interactionRepository.getFollowers(targetUser.id, pagination);
  }

  public async getFollowing(
    targetUserId: string,
    requesterUserId?: string,
    pagination?: PaginatedQuery
  ): Promise<PaginatedResult<UserPublicProfile>> {
    const targetUser = await this.resolveUser(targetUserId);

    const isOwner = Boolean(requesterUserId && requesterUserId === targetUser.id);
    if (!isOwner && !targetUser.config.privacy.showFollowersList) {
      throw new ForbiddenError('This user has set their following list to private');
    }

    return this.interactionRepository.getFollowing(targetUser.id, pagination);
  }

  public async getFollowingFeed(userId: string, pagination?: PaginatedQuery): Promise<PaginatedResult<PostWithAuthor>> {
    return this.interactionRepository.getFollowingFeed(userId, pagination);
  }

  // ================= COMMENTS =================
  public async addComment(postId: string, authorId: string, input: CreateCommentInput): Promise<CommentItem> {
    const post = await this.postRepository.findById(postId);
    if (!post || !post.published) {
      throw new NotFoundError('Post not found');
    }

    if (input.parentId) {
      const parentComment = await this.interactionRepository.findCommentById(input.parentId);
      if (!parentComment || parentComment.postId !== postId) {
        throw new BadRequestError('Parent comment not found on this post');
      }
    }

    const comment = await this.interactionRepository.createComment({
      postId,
      authorId,
      content: input.content,
      parentId: input.parentId || null,
    });

    if (this.realtimeService) {
      this.realtimeService
        .broadcastToPost(postId, 'post:comment', {
          postId,
          comment,
        })
        .catch(() => {});

      if (post.authorId && post.authorId !== authorId) {
        this.realtimeService
          .notifyUser(post.authorId, 'user:notification', {
            type: 'comment',
            postId,
            commentId: comment.id,
            actorId: authorId,
          })
          .catch(() => {});
      }
    }

    return comment;
  }

  public async getComments(postId: string): Promise<CommentItem[]> {
    const post = await this.postRepository.findById(postId);
    if (!post || !post.published) {
      throw new NotFoundError('Post not found');
    }

    return this.interactionRepository.getCommentsByPostId(postId);
  }

  public async deleteComment(commentId: string, userId: string, userRole: 'user' | 'admin'): Promise<void> {
    const success = await this.interactionRepository.deleteComment(commentId, userId, userRole === 'admin');
    if (!success) {
      throw new NotFoundError('Comment not found or you are not authorized to delete it');
    }
  }
}
