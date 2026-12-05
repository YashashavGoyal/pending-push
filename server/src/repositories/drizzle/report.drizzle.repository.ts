import { and, desc, eq, isNull } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { postReports, posts, users } from '../../db/schema/index.js';
import {
  CreatePostReportData,
  IReportRepository,
  PostReportItem,
  ReportStatus,
} from '../interfaces/report.repository.interface.js';
import { PostFormat } from '../../types/index.js';

export class ReportDrizzleRepository implements IReportRepository {
  public async create(data: CreatePostReportData): Promise<PostReportItem> {
    const [created] = await db
      .insert(postReports)
      .values({
        postId: data.postId,
        reporterId: data.reporterId,
        reason: data.reason,
        status: 'pending',
      })
      .returning();

    const item = await this.findById(created.id);
    if (!item) {
      return {
        id: created.id,
        postId: created.postId,
        postTitle: 'Reported Entry',
        postSlug: '',
        postFormat: 'article',
        reporterId: created.reporterId,
        reporterUsername: created.reporterId ? 'Member' : 'Anonymous Visitor',
        reason: created.reason,
        status: created.status as ReportStatus,
        resolvedById: created.resolvedById,
        resolvedAt: created.resolvedAt,
        createdAt: created.createdAt,
      };
    }
    return item;
  }

  public async findById(id: string): Promise<PostReportItem | null> {
    const [row] = await db
      .select({
        report: postReports,
        postTitle: posts.title,
        postSlug: posts.slug,
        postFormat: posts.format,
        reporterUsername: users.username,
      })
      .from(postReports)
      .innerJoin(posts, eq(postReports.postId, posts.id))
      .leftJoin(users, eq(postReports.reporterId, users.id))
      .where(eq(postReports.id, id))
      .limit(1);

    if (!row) return null;
    return {
      id: row.report.id,
      postId: row.report.postId,
      postTitle: row.postTitle,
      postSlug: row.postSlug,
      postFormat: row.postFormat as PostFormat,
      reporterId: row.report.reporterId,
      reporterUsername: row.reporterUsername || 'Anonymous Visitor',
      reason: row.report.reason,
      status: row.report.status as ReportStatus,
      resolvedById: row.report.resolvedById,
      resolvedAt: row.report.resolvedAt,
      createdAt: row.report.createdAt,
    };
  }

  public async findPending(limit = 50): Promise<PostReportItem[]> {
    const safeLimit = Math.min(100, Math.max(1, limit));
    const rows = await db
      .select({
        report: postReports,
        postTitle: posts.title,
        postSlug: posts.slug,
        postFormat: posts.format,
        reporterUsername: users.username,
      })
      .from(postReports)
      .innerJoin(posts, eq(postReports.postId, posts.id))
      .leftJoin(users, eq(postReports.reporterId, users.id))
      .where(and(eq(postReports.status, 'pending'), isNull(posts.deletedAt)))
      .orderBy(desc(postReports.createdAt))
      .limit(safeLimit);

    return rows.map((row) => ({
      id: row.report.id,
      postId: row.report.postId,
      postTitle: row.postTitle,
      postSlug: row.postSlug,
      postFormat: row.postFormat as PostFormat,
      reporterId: row.report.reporterId,
      reporterUsername: row.reporterUsername || 'Anonymous Visitor',
      reason: row.report.reason,
      status: row.report.status as ReportStatus,
      resolvedById: row.report.resolvedById,
      resolvedAt: row.report.resolvedAt,
      createdAt: row.report.createdAt,
    }));
  }

  public async resolve(
    id: string,
    status: 'dismissed' | 'redacted',
    resolvedById: string
  ): Promise<PostReportItem | null> {
    const [updated] = await db
      .update(postReports)
      .set({
        status,
        resolvedById,
        resolvedAt: new Date(),
      })
      .where(eq(postReports.id, id))
      .returning();

    if (!updated) return null;
    return this.findById(updated.id);
  }

  public async resolveAllForPost(
    postId: string,
    status: 'dismissed' | 'redacted',
    resolvedById: string
  ): Promise<void> {
    await db
      .update(postReports)
      .set({
        status,
        resolvedById,
        resolvedAt: new Date(),
      })
      .where(and(eq(postReports.postId, postId), eq(postReports.status, 'pending')));
  }
}
