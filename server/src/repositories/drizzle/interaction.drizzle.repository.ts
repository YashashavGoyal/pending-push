import { eq, and, or, sql, desc, inArray, isNull } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { claps, bookmarks, follows, comments, posts, users, postTags, tags } from '../../db/schema/index.js';
import { IInteractionRepository, CreateCommentData, UserInteractionsStatus } from '../interfaces/interaction.repository.interface.js';
import {
  ClapResult,
  CommentItem,
  PostWithAuthor,
  PostFormat,
  UserPublicProfile,
  PaginatedQuery,
  PaginatedResult,
} from '../../types/index.js';
import { BadRequestError } from '../../errors/app-error.js';

export class InteractionDrizzleRepository implements IInteractionRepository {
  private async getTagsForPosts(postIds: string[]): Promise<Map<string, string[]>> {
    const tagMap = new Map<string, string[]>();
    if (postIds.length === 0) return tagMap;

    const rows = await db
      .select({ postId: postTags.postId, name: tags.name })
      .from(postTags)
      .innerJoin(tags, eq(postTags.tagId, tags.id))
      .where(inArray(postTags.postId, postIds))
      .orderBy(tags.name);

    for (const r of rows) {
      const list = tagMap.get(r.postId) || [];
      list.push(r.name);
      tagMap.set(r.postId, list);
    }
    return tagMap;
  }

  // ================= CLAPS =================
  public async clap(
    postId: string,
    userId: string,
    increment = 1,
    maxClaps = 50,
    toggle = false
  ): Promise<ClapResult> {
    const cap = Math.max(1, Math.min(maxClaps, 50));
    const inc = Math.max(1, Math.min(increment, cap));

    return db.transaction(async (tx) => {
      if (toggle) {
        const [existing] = await tx
          .select({ count: claps.count })
          .from(claps)
          .where(and(eq(claps.postId, postId), eq(claps.userId, userId)))
          .limit(1);

        if (existing && Number(existing.count) >= 1) {
          await tx
            .delete(claps)
            .where(and(eq(claps.postId, postId), eq(claps.userId, userId)));
        } else {
          await tx
            .insert(claps)
            .values({
              postId,
              userId,
              count: 1,
            })
            .onConflictDoUpdate({
              target: [claps.postId, claps.userId],
              set: {
                count: 1,
                updatedAt: new Date(),
              },
            });
        }
      } else {
        await tx
          .insert(claps)
          .values({
            postId,
            userId,
            count: inc,
          })
          .onConflictDoUpdate({
            target: [claps.postId, claps.userId],
            set: {
              count: sql`LEAST(${cap}, ${claps.count} + ${inc})`,
              updatedAt: new Date(),
            },
          });
      }

      const [userClap] = await tx
        .select({ count: claps.count })
        .from(claps)
        .where(and(eq(claps.postId, postId), eq(claps.userId, userId)));

      const [sumResult] = await tx
        .select({ total: sql<string>`COALESCE(SUM(${claps.count}), 0)::bigint` })
        .from(claps)
        .where(eq(claps.postId, postId));

      const totalClaps = Number(sumResult?.total || 0);

      // Synchronize denormalized claps count on posts table inside same transaction
      await tx.update(posts).set({ clapsCount: totalClaps }).where(eq(posts.id, postId));

      return {
        userClaps: Number(userClap?.count || 0),
        totalClaps,
      };
    });
  }

  public async getUserClaps(postId: string, userId: string): Promise<number> {
    const [row] = await db
      .select({ count: claps.count })
      .from(claps)
      .where(and(eq(claps.postId, postId), eq(claps.userId, userId)))
      .limit(1);

    return Number(row?.count || 0);
  }

  public async getUserInteractionsForPosts(
    userId: string,
    postIds: string[],
    authorId?: string
  ): Promise<UserInteractionsStatus> {
    const clapsByPostId: Record<string, number> = {};
    let bookmarkedPostIds: string[] = [];

    if (postIds.length > 0) {
      const [clapRows, bookmarkRows] = await Promise.all([
        db
          .select({ postId: claps.postId, count: claps.count })
          .from(claps)
          .where(and(eq(claps.userId, userId), inArray(claps.postId, postIds))),
        db
          .select({ postId: bookmarks.postId })
          .from(bookmarks)
          .where(and(eq(bookmarks.userId, userId), inArray(bookmarks.postId, postIds))),
      ]);

      for (const r of clapRows) {
        clapsByPostId[r.postId] = Number(r.count || 0);
      }
      bookmarkedPostIds = bookmarkRows.map((r) => r.postId);
    }

    let followingAuthor: boolean | undefined;
    if (authorId) {
      followingAuthor = await this.isFollowing(userId, authorId);
    }

    return {
      clapsByPostId,
      bookmarkedPostIds,
      ...(followingAuthor !== undefined ? { followingAuthor } : {}),
    };
  }

  // ================= BOOKMARKS =================
  public async toggleBookmark(postId: string, userId: string): Promise<boolean> {
    const [existing] = await db
      .select()
      .from(bookmarks)
      .where(and(eq(bookmarks.userId, userId), eq(bookmarks.postId, postId)))
      .limit(1);

    if (existing) {
      await db
        .delete(bookmarks)
        .where(and(eq(bookmarks.userId, userId), eq(bookmarks.postId, postId)));
      return false; // removed
    }

    await db.insert(bookmarks).values({ userId, postId });
    return true; // bookmarked
  }

  public async isBookmarked(postId: string, userId: string): Promise<boolean> {
    const [row] = await db
      .select()
      .from(bookmarks)
      .where(and(eq(bookmarks.userId, userId), eq(bookmarks.postId, postId)))
      .limit(1);

    return !!row;
  }

  public async getUserBookmarks(userId: string, pagination?: PaginatedQuery): Promise<PaginatedResult<PostWithAuthor>> {
    const limit = Math.min(50, Math.max(1, pagination?.limit || 10));
    const conditions = [
      eq(bookmarks.userId, userId),
      eq(posts.status, 'published'),
      isNull(posts.deletedAt),
      or(isNull(posts.authorId), isNull(users.deletedAt))!,
    ];

    if (pagination?.cursor) {
      const [cursorBm] = await db
        .select({ createdAt: bookmarks.createdAt, postId: bookmarks.postId })
        .from(bookmarks)
        .where(and(eq(bookmarks.userId, userId), eq(bookmarks.postId, pagination.cursor)))
        .limit(1);
      if (cursorBm) {
        conditions.push(
          sql`(${bookmarks.createdAt}, ${bookmarks.postId}) < (${cursorBm.createdAt}, ${cursorBm.postId})`
        );
      }
    }

    const rows = await db
      .select({
        post: posts,
        author: {
          id: users.id,
          username: users.username,
          name: users.name,
          avatarUrl: users.avatarUrl,
        },
      })
      .from(bookmarks)
      .innerJoin(posts, eq(bookmarks.postId, posts.id))
      .leftJoin(users, eq(posts.authorId, users.id))
      .where(and(...conditions))
      .orderBy(desc(bookmarks.createdAt), desc(bookmarks.postId))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const tagsMap = await this.getTagsForPosts(items.map(({ post }) => post.id));

    const mapped: PostWithAuthor[] = items.map(({ post, author }) => {
      const authorInfo =
        post.isAnonymous || !author?.id
          ? { id: 'anonymous', username: 'Anonymous Developer', name: 'Anonymous', avatarUrl: null }
          : { id: author.id, username: author.username || 'author', name: author.name, avatarUrl: author.avatarUrl };

      let contentString = '';
      if (typeof post.content === 'object' && post.content !== null && 'body' in post.content) {
        contentString = String((post.content as Record<string, unknown>).body);
      } else {
        contentString = post.contentText || '';
      }

      return {
        id: post.id,
        title: post.title,
        slug: post.slug,
        content: contentString,
        summary: post.summary,
        coverImage: post.coverImage,
        format: post.format as PostFormat,
        isAnonymous: post.isAnonymous,
        published: post.status === 'published',
        readingTimeMinutes: post.readingTimeMinutes,
        viewsCount: post.viewsCount,
        clapsCount: post.clapsCount,
        authorId: post.authorId,
        author: authorInfo,
        tags: tagsMap.get(post.id) || [],
        config: (post.config as Record<string, unknown>) || {},
        metadata: (post.metadata as Record<string, unknown>) || {},
        publishedAt: post.publishedAt,
        createdAt: post.createdAt,
        updatedAt: post.updatedAt,
      };
    });

    return {
      items: mapped,
      hasMore,
      nextCursor: hasMore && mapped.length > 0 ? mapped[mapped.length - 1].id : null,
    };
  }

  // ================= FOLLOWS =================
  public async toggleFollow(followerId: string, followingId: string): Promise<boolean> {
    if (followerId === followingId) {
      throw new BadRequestError('You cannot follow yourself');
    }

    const [existing] = await db
      .select()
      .from(follows)
      .where(and(eq(follows.followerId, followerId), eq(follows.followingId, followingId)))
      .limit(1);

    if (existing) {
      await db
        .delete(follows)
        .where(and(eq(follows.followerId, followerId), eq(follows.followingId, followingId)));
      return false; // unfollowed
    }

    await db.insert(follows).values({ followerId, followingId });
    return true; // followed
  }

  public async isFollowing(followerId: string, followingId: string): Promise<boolean> {
    const [row] = await db
      .select()
      .from(follows)
      .where(and(eq(follows.followerId, followerId), eq(follows.followingId, followingId)))
      .limit(1);

    return !!row;
  }

  public async getFollowers(userId: string, pagination?: PaginatedQuery): Promise<PaginatedResult<UserPublicProfile>> {
    const limit = Math.min(50, Math.max(1, pagination?.limit || 20));
    const conditions = [eq(follows.followingId, userId), isNull(users.deletedAt)];

    if (pagination?.cursor) {
      const [cursorRow] = await db
        .select({ createdAt: follows.createdAt, followerId: follows.followerId })
        .from(follows)
        .where(and(eq(follows.followingId, userId), eq(follows.followerId, pagination.cursor)))
        .limit(1);
      if (cursorRow) {
        conditions.push(
          sql`(${follows.createdAt}, ${follows.followerId}) < (${cursorRow.createdAt}, ${cursorRow.followerId})`
        );
      }
    }

    const rows = await db
      .select({ follower: users })
      .from(follows)
      .innerJoin(users, eq(follows.followerId, users.id))
      .where(and(...conditions))
      .orderBy(desc(follows.createdAt), desc(follows.followerId))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;

    return {
      items: items.map(({ follower }) => {
        const { passwordHash: _, ...publicProfile } = follower;
        return publicProfile as UserPublicProfile;
      }),
      hasMore,
      nextCursor: hasMore && items.length > 0 ? items[items.length - 1].follower.id : null,
    };
  }

  public async getFollowing(userId: string, pagination?: PaginatedQuery): Promise<PaginatedResult<UserPublicProfile>> {
    const limit = Math.min(50, Math.max(1, pagination?.limit || 20));
    const conditions = [eq(follows.followerId, userId), isNull(users.deletedAt)];

    if (pagination?.cursor) {
      const [cursorRow] = await db
        .select({ createdAt: follows.createdAt, followingId: follows.followingId })
        .from(follows)
        .where(and(eq(follows.followerId, userId), eq(follows.followingId, pagination.cursor)))
        .limit(1);
      if (cursorRow) {
        conditions.push(
          sql`(${follows.createdAt}, ${follows.followingId}) < (${cursorRow.createdAt}, ${cursorRow.followingId})`
        );
      }
    }

    const rows = await db
      .select({ following: users })
      .from(follows)
      .innerJoin(users, eq(follows.followingId, users.id))
      .where(and(...conditions))
      .orderBy(desc(follows.createdAt), desc(follows.followingId))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;

    return {
      items: items.map(({ following }) => {
        const { passwordHash: _, ...publicProfile } = following;
        return publicProfile as UserPublicProfile;
      }),
      hasMore,
      nextCursor: hasMore && items.length > 0 ? items[items.length - 1].following.id : null,
    };
  }

  public async getFollowingFeed(userId: string, pagination?: PaginatedQuery): Promise<PaginatedResult<PostWithAuthor>> {
    const limit = Math.min(50, Math.max(1, pagination?.limit || 10));

    // Subquery: active users being followed by userId
    const followingRows = await db
      .select({ followingId: follows.followingId })
      .from(follows)
      .innerJoin(users, eq(follows.followingId, users.id))
      .where(and(eq(follows.followerId, userId), isNull(users.deletedAt)));

    const followingIds = followingRows.map((r) => r.followingId);

    if (followingIds.length === 0) {
      return { items: [], hasMore: false, nextCursor: null };
    }

    const conditions = [
      inArray(posts.authorId, followingIds),
      eq(posts.status, 'published'),
      isNull(posts.deletedAt),
    ];

    if (pagination?.cursor) {
      const [cursorPost] = await db
        .select({ publishedAt: posts.publishedAt, id: posts.id })
        .from(posts)
        .where(eq(posts.id, pagination.cursor))
        .limit(1);
      if (cursorPost && cursorPost.publishedAt) {
        conditions.push(
          sql`(${posts.publishedAt}, ${posts.id}) < (${cursorPost.publishedAt}, ${cursorPost.id})`
        );
      }
    }

    const rows = await db
      .select({
        post: posts,
        author: {
          id: users.id,
          username: users.username,
          name: users.name,
          avatarUrl: users.avatarUrl,
        },
      })
      .from(posts)
      .innerJoin(users, eq(posts.authorId, users.id))
      .where(and(...conditions, isNull(users.deletedAt)))
      .orderBy(desc(posts.publishedAt), desc(posts.id))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const tagsMap = await this.getTagsForPosts(items.map(({ post }) => post.id));

    const mapped: PostWithAuthor[] = items.map(({ post: r, author: authorRow }) => {
      const author = r.isAnonymous
        ? { id: 'anonymous', username: 'Anonymous Developer', name: 'Anonymous', avatarUrl: null }
        : { id: authorRow.id, username: authorRow.username, name: authorRow.name, avatarUrl: authorRow.avatarUrl };

      let contentString = '';
      if (typeof r.content === 'object' && r.content !== null && 'body' in r.content) {
        contentString = String((r.content as Record<string, unknown>).body);
      } else {
        contentString = r.contentText || '';
      }

      return {
        id: r.id,
        title: r.title,
        slug: r.slug,
        content: contentString,
        summary: r.summary,
        coverImage: r.coverImage,
        format: r.format as PostFormat,
        isAnonymous: r.isAnonymous,
        published: r.status === 'published',
        readingTimeMinutes: r.readingTimeMinutes,
        viewsCount: r.viewsCount,
        clapsCount: r.clapsCount,
        authorId: r.authorId,
        author,
        tags: tagsMap.get(r.id) || [],
        config: (r.config as Record<string, unknown>) || {},
        metadata: (r.metadata as Record<string, unknown>) || {},
        publishedAt: r.publishedAt,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      };
    });

    return {
      items: mapped,
      hasMore,
      nextCursor: hasMore && mapped.length > 0 ? mapped[mapped.length - 1].id : null,
    };
  }

  // ================= COMMENTS =================
  public async findCommentById(commentId: string): Promise<CommentItem | null> {
    const [row] = await db
      .select()
      .from(comments)
      .where(and(eq(comments.id, commentId), isNull(comments.deletedAt)))
      .limit(1);

    if (!row) return null;

    return {
      id: row.id,
      postId: row.postId,
      authorId: row.authorId,
      parentId: row.parentId,
      content: row.content,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
  public async createComment(data: CreateCommentData): Promise<CommentItem> {
    const [created] = await db
      .insert(comments)
      .values({
        postId: data.postId,
        authorId: data.authorId,
        parentId: data.parentId || null,
        content: data.content,
      })
      .returning();

    const [author] = await db
      .select({
        id: users.id,
        username: users.username,
        name: users.name,
        avatarUrl: users.avatarUrl,
      })
      .from(users)
      .where(eq(users.id, data.authorId))
      .limit(1);

    return {
      id: created.id,
      postId: created.postId,
      authorId: created.authorId,
      parentId: created.parentId,
      content: created.content,
      author,
      replies: [],
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    };
  }

  public async getCommentsByPostId(postId: string): Promise<CommentItem[]> {
    const rows = await db
      .select({
        comment: comments,
        author: {
          id: users.id,
          username: users.username,
          name: users.name,
          avatarUrl: users.avatarUrl,
        },
      })
      .from(comments)
      .innerJoin(users, eq(comments.authorId, users.id))
      .where(and(eq(comments.postId, postId), isNull(comments.deletedAt), isNull(users.deletedAt)))
      .orderBy(comments.createdAt)
      .limit(500);

    // Build hierarchical comment tree (avoid promoting orphaned replies when parents are deleted)
    const commentMap = new Map<string, CommentItem>();
    const roots: CommentItem[] = [];

    for (const { comment, author } of rows) {
      const item: CommentItem = {
        id: comment.id,
        postId: comment.postId,
        authorId: comment.authorId,
        parentId: comment.parentId,
        content: comment.content,
        author,
        replies: [],
        createdAt: comment.createdAt,
        updatedAt: comment.updatedAt,
      };
      commentMap.set(comment.id, item);
    }

    for (const item of commentMap.values()) {
      if (!item.parentId) {
        roots.push(item);
      } else if (commentMap.has(item.parentId)) {
        commentMap.get(item.parentId)!.replies!.push(item);
      }
    }

    return roots;
  }

  public async deleteComment(commentId: string, authorId: string, isAdmin = false): Promise<boolean> {
    const [comment] = await db
      .select()
      .from(comments)
      .where(and(eq(comments.id, commentId), isNull(comments.deletedAt)))
      .limit(1);

    if (!comment) return false;
    if (comment.authorId !== authorId && !isAdmin) return false;

    // Soft delete
    const [updated] = await db
      .update(comments)
      .set({ deletedAt: new Date() })
      .where(eq(comments.id, commentId))
      .returning();

    return !!updated;
  }
}
