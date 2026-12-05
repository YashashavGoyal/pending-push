import { randomUUID } from 'node:crypto';
import {
  CreatePostReportData,
  IReportRepository,
  PostReportItem,
} from '../../src/repositories/interfaces/report.repository.interface.js';

export class MockReportRepository implements IReportRepository {
  public reports: Map<string, PostReportItem> = new Map();

  public async create(data: CreatePostReportData): Promise<PostReportItem> {
    const item: PostReportItem = {
      id: randomUUID(),
      postId: data.postId,
      postTitle: 'Reported Post',
      postSlug: 'reported-post',
      postFormat: 'confession',
      reporterId: data.reporterId,
      reporterUsername: data.reporterId ? 'reporter' : 'Anonymous Visitor',
      reason: data.reason,
      status: 'pending',
      resolvedById: null,
      resolvedAt: null,
      createdAt: new Date(),
    };
    this.reports.set(item.id, item);
    return item;
  }

  public async findById(id: string): Promise<PostReportItem | null> {
    return this.reports.get(id) || null;
  }

  public async findPending(limit = 50): Promise<PostReportItem[]> {
    return Array.from(this.reports.values())
      .filter((r) => r.status === 'pending')
      .slice(0, limit);
  }

  public async resolve(
    id: string,
    status: 'dismissed' | 'redacted',
    resolvedById: string
  ): Promise<PostReportItem | null> {
    const existing = this.reports.get(id);
    if (!existing) return null;
    const updated: PostReportItem = {
      ...existing,
      status,
      resolvedById,
      resolvedAt: new Date(),
    };
    this.reports.set(id, updated);
    return updated;
  }

  public async resolveAllForPost(
    postId: string,
    status: 'dismissed' | 'redacted',
    resolvedById: string
  ): Promise<void> {
    for (const [id, r] of this.reports.entries()) {
      if (r.postId === postId && r.status === 'pending') {
        this.reports.set(id, {
          ...r,
          status,
          resolvedById,
          resolvedAt: new Date(),
        });
      }
    }
  }
}
