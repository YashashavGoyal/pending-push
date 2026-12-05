import { eq, and, sql, desc, gte, lte, isNull } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { users, posts, follows, comments } from '../../db/schema/index.js';
import { IAnalyticsRepository } from '../interfaces/analytics.repository.interface.js';
import {
  AuthorTelemetry,
  PlatformStats,
  AdminUserItem,
  UserRole,
  PaginatedQuery,
  PaginatedResult,
  StoryMetric,
  PostFormat,
  PostStatus,
} from '../../types/index.js';

export class AnalyticsDrizzleRepository implements IAnalyticsRepository {
  public async getUserActivityDays(
    userId: string,
    startDate: Date,
    endDate: Date
  ): Promise<Map<string, number>> {
    const activityMap = new Map<string, number>();

    // 1. Non-anonymous published posts (prevent anonymous confession timestamp side-channel in public heatmaps)
    const postRows = await db
      .select({
        day: sql<string>`TO_CHAR(${posts.publishedAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`,
        count: sql<number>`COUNT(*)::int`,
      })
      .from(posts)
      .where(
        and(
          eq(posts.authorId, userId),
          eq(posts.status, 'published'),
          eq(posts.isAnonymous, false),
          isNull(posts.deletedAt),
          gte(posts.publishedAt, startDate),
          lte(posts.publishedAt, endDate)
        )
      )
      .groupBy(sql`TO_CHAR(${posts.publishedAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`);

    for (const r of postRows) {
      if (r.day) {
        activityMap.set(r.day, (activityMap.get(r.day) || 0) + Number(r.count || 0));
      }
    }

    // 2. Comments contributed
    const commentRows = await db
      .select({
        day: sql<string>`TO_CHAR(${comments.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`,
        count: sql<number>`COUNT(*)::int`,
      })
      .from(comments)
      .where(
        and(
          eq(comments.authorId, userId),
          isNull(comments.deletedAt),
          gte(comments.createdAt, startDate),
          lte(comments.createdAt, endDate)
        )
      )
      .groupBy(sql`TO_CHAR(${comments.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`);

    for (const r of commentRows) {
      if (r.day) {
        activityMap.set(r.day, (activityMap.get(r.day) || 0) + Number(r.count || 0));
      }
    }

    return activityMap;
  }

  public async getAuthorTelemetry(authorId: string): Promise<AuthorTelemetry> {
    // 1. Aggregates across posts (bigint SUM casts prevent 32-bit int overflow)
    const [stats] = await db
      .select({
        totalViews: sql<string>`COALESCE(SUM(${posts.viewsCount}), 0)::bigint`,
        totalClaps: sql<string>`COALESCE(SUM(${posts.clapsCount}), 0)::bigint`,
        publishedCount: sql<number>`COUNT(*) FILTER (WHERE ${posts.status} = 'published')::int`,
        draftsCount: sql<number>`COUNT(*) FILTER (WHERE ${posts.status} = 'draft')::int`,
      })
      .from(posts)
      .where(and(eq(posts.authorId, authorId), isNull(posts.deletedAt)));

    // 2. Active followers count (excludes soft-deleted users)
    const [followerStats] = await db
      .select({
        count: sql<number>`COUNT(*)::int`,
      })
      .from(follows)
      .innerJoin(users, eq(follows.followerId, users.id))
      .where(and(eq(follows.followingId, authorId), isNull(users.deletedAt)));

    const totalViews = Number(stats?.totalViews || 0);
    const totalClaps = Number(stats?.totalClaps || 0);
    const publishedPushesCount = Number(stats?.publishedCount || 0);
    const draftsCount = Number(stats?.draftsCount || 0);
    const totalFollowers = Number(followerStats?.count || 0);

    // Honest engagement ratio (0 when no views recorded)
    const avgRetentionRate = totalViews > 0
      ? Math.min(100, +((totalClaps / totalViews) * 100).toFixed(1))
      : 0;

    // 3. Recent stories
    const recent = await db
      .select({
        id: posts.id,
        title: posts.title,
        slug: posts.slug,
        format: posts.format,
        status: posts.status,
        viewsCount: posts.viewsCount,
        clapsCount: posts.clapsCount,
        publishedAt: posts.publishedAt,
        createdAt: posts.createdAt,
      })
      .from(posts)
      .where(and(eq(posts.authorId, authorId), isNull(posts.deletedAt)))
      .orderBy(desc(posts.createdAt))
      .limit(10);

    const recentStories: StoryMetric[] = recent.map((s) => ({
      id: s.id,
      title: s.title,
      slug: s.slug,
      format: s.format as PostFormat,
      status: s.status as PostStatus,
      viewsCount: s.viewsCount,
      clapsCount: s.clapsCount,
      publishedAt: s.publishedAt,
      createdAt: s.createdAt,
    }));

    return {
      totalViews,
      totalClaps,
      totalFollowers,
      publishedPushesCount,
      draftsCount,
      avgRetentionRate,
      recentStories,
    };
  }

  public async getPlatformStats(): Promise<PlatformStats> {
    const [userCount] = await db
      .select({ count: sql<number>`COUNT(*)::int` })
      .from(users)
      .where(isNull(users.deletedAt));

    const [postStats] = await db
      .select({
        totalPosts: sql<number>`COUNT(*)::int`,
        publishedPosts: sql<number>`COUNT(*) FILTER (WHERE ${posts.status} = 'published')::int`,
        drafts: sql<number>`COUNT(*) FILTER (WHERE ${posts.status} = 'draft')::int`,
        confessions: sql<number>`COUNT(*) FILTER (WHERE ${posts.format} = 'confession')::int`,
        totalClaps: sql<string>`COALESCE(SUM(${posts.clapsCount}), 0)::bigint`,
      })
      .from(posts)
      .where(isNull(posts.deletedAt));

    const [commentStats] = await db
      .select({ count: sql<number>`COUNT(*)::int` })
      .from(comments)
      .where(isNull(comments.deletedAt));

    return {
      totalUsers: Number(userCount?.count || 0),
      totalPosts: Number(postStats?.totalPosts || 0),
      totalPublishedPosts: Number(postStats?.publishedPosts || 0),
      totalDrafts: Number(postStats?.drafts || 0),
      totalConfessions: Number(postStats?.confessions || 0),
      totalComments: Number(commentStats?.count || 0),
      totalClaps: Number(postStats?.totalClaps || 0),
    };
  }

  public async getAdminUsers(pagination?: PaginatedQuery): Promise<PaginatedResult<AdminUserItem>> {
    const limit = Math.min(50, Math.max(1, pagination?.limit || 20));

    let whereClause: ReturnType<typeof sql> | undefined;
    if (pagination?.cursor) {
      const [cursorUser] = await db
        .select({ createdAt: users.createdAt, id: users.id })
        .from(users)
        .where(eq(users.id, pagination.cursor))
        .limit(1);
      if (cursorUser) {
        whereClause = sql`(${users.createdAt}, ${users.id}) < (${cursorUser.createdAt}, ${cursorUser.id})`;
      }
    }

    const baseQuery = db
      .select({
        id: users.id,
        name: users.name,
        username: users.username,
        email: users.email,
        role: users.role,
        deletedAt: users.deletedAt,
        createdAt: users.createdAt,
        postsCount: sql<number>`(SELECT COUNT(*)::int FROM ${posts} WHERE ${posts.authorId} = ${users.id} AND ${isNull(posts.deletedAt)})`,
      })
      .from(users);

    const rows = whereClause
      ? await baseQuery.where(whereClause).orderBy(desc(users.createdAt), desc(users.id)).limit(limit + 1)
      : await baseQuery.orderBy(desc(users.createdAt), desc(users.id)).limit(limit + 1);

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;

    const mapped: AdminUserItem[] = items.map((u) => ({
      id: u.id,
      name: u.name,
      username: u.username,
      email: u.email,
      role: u.role as UserRole,
      status: u.deletedAt ? 'Suspended' : 'Active',
      postsCount: Number(u.postsCount || 0),
      createdAt: u.createdAt,
    }));

    return {
      items: mapped,
      hasMore,
      nextCursor: hasMore && mapped.length > 0 ? mapped[mapped.length - 1].id : null,
    };
  }

  public async updateUserRole(userId: string, role: UserRole): Promise<AdminUserItem | null> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId);
    if (!isUuid) return null;

    const [updated] = await db
      .update(users)
      .set({ role, updatedAt: new Date() })
      .where(and(eq(users.id, userId), isNull(users.deletedAt)))
      .returning();

    if (!updated) return null;

    const [postCount] = await db
      .select({ count: sql<number>`COUNT(*)::int` })
      .from(posts)
      .where(and(eq(posts.authorId, userId), isNull(posts.deletedAt)));

    return {
      id: updated.id,
      name: updated.name,
      username: updated.username,
      email: updated.email,
      role: updated.role as UserRole,
      status: updated.deletedAt ? 'Suspended' : 'Active',
      postsCount: Number(postCount?.count || 0),
      createdAt: updated.createdAt,
    };
  }
}
