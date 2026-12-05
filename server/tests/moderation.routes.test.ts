import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FastifyInstance } from 'fastify';
import bcrypt from 'bcrypt';
import { createApp } from '../src/app.js';
import { MockUserRepository } from './mocks/mock-user.repository.js';
import { MockSessionRepository } from './mocks/mock-session.repository.js';
import { MockPostRepository } from './mocks/mock-post.repository.js';
import { MockContactRepository } from './mocks/mock-contact.repository.js';
import { MockReportRepository } from './mocks/mock-report.repository.js';

describe('Post Reporting & Admin Moderation Endpoints', () => {
  let app: FastifyInstance;
  let mockUserRepo: MockUserRepository;
  let mockPostRepo: MockPostRepository;
  let mockReportRepo: MockReportRepository;
  let adminToken: string;
  let userToken: string;

  beforeEach(async () => {
    mockUserRepo = new MockUserRepository();
    mockPostRepo = new MockPostRepository();
    mockReportRepo = new MockReportRepository();

    app = await createApp({
      userRepository: mockUserRepo,
      sessionRepository: new MockSessionRepository(),
      postRepository: mockPostRepo,
      contactRepository: new MockContactRepository(),
      reportRepository: mockReportRepo,
    });
    await app.ready();

    const adminHash = await bcrypt.hash('adminpass123', 10);
    await mockUserRepo.create({
      username: 'modadmin',
      email: 'modadmin@example.com',
      passwordHash: adminHash,
      role: 'admin',
    });

    const adminLoginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/login',
      payload: { username: 'modadmin', password: 'adminpass123' },
    });
    adminToken = JSON.parse(adminLoginRes.body).accessToken;

    const regRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: {
        username: 'member1',
        email: 'member1@example.com',
        password: 'password123',
      },
    });
    userToken = JSON.parse(regRes.body).accessToken;
  });

  afterEach(async () => {
    await app.close();
  });

  it('allows reporting a confession and resolves via admin dismiss or redact', async () => {
    const conf1Res = await app.inject({
      method: 'POST',
      url: '/api/v1/posts/new',
      payload: {
        title: 'Flagged Confession One',
        content: 'Sharing sensitive client details publicly.',
        format: 'confession',
      },
    });
    const conf1Id = JSON.parse(conf1Res.body).post.id;

    // Guest or user reports confession
    const reportRes = await app.inject({
      method: 'POST',
      url: `/api/v1/posts/${conf1Id}/report`,
      payload: { reason: 'Contains sensitive leaked credentials' },
    });
    expect(reportRes.statusCode).toBe(201);
    const reportId = JSON.parse(reportRes.body).report.id;

    // Non-admin cannot view or resolve reports
    const deniedRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/reports',
      headers: { authorization: `Bearer ${userToken}` },
    });
    expect(deniedRes.statusCode).toBe(403);

    // Admin inspects queue
    const listRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/reports',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(listRes.statusCode).toBe(200);
    const listBody = JSON.parse(listRes.body);
    expect(listBody.reports).toHaveLength(1);
    expect(listBody.reports[0].reason).toBe('Contains sensitive leaked credentials');

    // Admin redacts offending post
    const redactRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/reports/${reportId}/resolve`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { action: 'redact' },
    });
    expect(redactRes.statusCode).toBe(200);

    // Post removed & pending queue empty
    expect(await mockPostRepo.findById(conf1Id)).toBeNull();
    const afterList = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/reports',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(JSON.parse(afterList.body).reports).toHaveLength(0);
  });

  it('supports dismissing a report while keeping the post published', async () => {
    const postRes = await app.inject({
      method: 'POST',
      url: '/api/v1/posts/new',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        title: 'Valid Engineering Critique',
        content: 'Architectural review of cache invalidation trade-offs.',
        format: 'article',
      },
    });
    const postId = JSON.parse(postRes.body).post.id;

    const reportRes = await app.inject({
      method: 'POST',
      url: `/api/v1/posts/${postId}/report`,
      headers: { authorization: `Bearer ${userToken}` },
      payload: { reason: 'False alarm report for moderation check' },
    });
    const reportId = JSON.parse(reportRes.body).report.id;

    const dismissRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/reports/${reportId}/resolve`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { action: 'dismiss' },
    });
    expect(dismissRes.statusCode).toBe(200);
    expect(await mockPostRepo.findById(postId)).not.toBeNull();
  });
});
