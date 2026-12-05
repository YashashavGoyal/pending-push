import { IUserRepository } from '../repositories/interfaces/user.repository.interface.js';
import { IPostRepository } from '../repositories/interfaces/post.repository.interface.js';
import { IContactRepository } from '../repositories/interfaces/contact.repository.interface.js';
import { IAnalyticsRepository } from '../repositories/interfaces/analytics.repository.interface.js';
import { ISessionRepository } from '../repositories/interfaces/session.repository.interface.js';
import { IReportRepository, PostReportItem } from '../repositories/interfaces/report.repository.interface.js';
import { NotFoundError } from '../errors/app-error.js';
import { User, AdminUserItem, Post, ContactMessage, PaginatedResult } from '../types/index.js';

export class AdminService {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly postRepository: IPostRepository,
    private readonly contactRepository: IContactRepository,
    private readonly analyticsRepository?: IAnalyticsRepository,
    private readonly sessionRepository?: ISessionRepository,
    private readonly reportRepository?: IReportRepository
  ) {}

  public async getAllUsers(limit = 50, cursor?: string): Promise<PaginatedResult<User | AdminUserItem>> {
    if (this.analyticsRepository) {
      return this.analyticsRepository.getAdminUsers({ limit, cursor });
    }
    return this.userRepository.findAll({ limit, cursor });
  }

  public async deleteUser(id: string): Promise<void> {
    const user = await this.userRepository.findById(id);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    await this.userRepository.deleteById(id);
    if (this.sessionRepository) {
      await this.sessionRepository.revokeAllForUser(id);
    }
  }

  public async getUserPosts(userId: string, limit = 20, cursor?: string): Promise<PaginatedResult<Post>> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    const result = await this.postRepository.findByAuthorId(userId, { limit, cursor });
    // Safe Harbor: never expose author attribution on anonymous confessions even in admin endpoints
    return {
      ...result,
      items: result.items.map((p) => (p.isAnonymous ? { ...p, authorId: 'anonymous' } : p)),
    };
  }

  public async getAllPosts(limit = 50, cursor?: string) {
    const result = await this.postRepository.findFeed({ limit, cursor, includeUnpublished: true });
    return {
      ...result,
      items: result.items.map((p) => (p.isAnonymous ? { ...p, authorId: 'anonymous' } : p)),
    };
  }

  public async getAllContacts(limit = 50, cursor?: string): Promise<PaginatedResult<ContactMessage>> {
    return this.contactRepository.findAll({ limit, cursor });
  }

  public async deleteContact(id: string): Promise<void> {
    const contact = await this.contactRepository.findById(id);
    if (!contact) {
      throw new NotFoundError('Contact message not found');
    }
    await this.contactRepository.deleteById(id);
  }

  public async getPendingReports(limit = 50): Promise<PostReportItem[]> {
    if (!this.reportRepository) return [];
    return this.reportRepository.findPending(limit);
  }

  public async resolveReport(
    reportId: string,
    action: 'dismiss' | 'redact',
    adminUserId: string
  ): Promise<void> {
    if (!this.reportRepository) {
      throw new NotFoundError('Report repository not configured');
    }
    const report = await this.reportRepository.findById(reportId);
    if (!report) {
      throw new NotFoundError('Moderation report not found');
    }

    if (action === 'redact') {
      await this.postRepository.deleteById(report.postId);
      await this.reportRepository.resolveAllForPost(report.postId, 'redacted', adminUserId);
      return;
    }

    await this.reportRepository.resolve(reportId, 'dismissed', adminUserId);
  }
}
