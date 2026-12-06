import { PostFormat } from '../../types/index.js';

export type ReportStatus = 'pending' | 'dismissed' | 'redacted';

export interface PostReportItem {
  id: string;
  postId: string;
  postTitle: string;
  postSlug: string;
  postFormat: PostFormat;
  reporterId: string | null;
  reporterUsername: string;
  reason: string;
  status: ReportStatus;
  resolvedById: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
}

export interface CreatePostReportData {
  postId: string;
  reporterId: string | null;
  reason: string;
}

export interface IReportRepository {
  create(data: CreatePostReportData): Promise<PostReportItem>;
  findById(id: string): Promise<PostReportItem | null>;
  findPending(limit?: number): Promise<PostReportItem[]>;
  resolve(id: string, status: 'dismissed' | 'redacted', resolvedById: string): Promise<PostReportItem | null>;
  resolveAllForPost(postId: string, status: 'dismissed' | 'redacted', resolvedById: string): Promise<void>;
}
