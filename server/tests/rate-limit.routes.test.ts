import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FastifyInstance } from 'fastify';
import { createApp } from '../src/app.js';
import { MockUserRepository } from './mocks/mock-user.repository.js';
import { MockSessionRepository } from './mocks/mock-session.repository.js';
import { MockPostRepository } from './mocks/mock-post.repository.js';
import { MockContactRepository } from './mocks/mock-contact.repository.js';
import { MockInteractionRepository } from './mocks/mock-interaction.repository.js';

describe('Rate Limiting & Key Isolation (IP vs userId vs Hybrid)', () => {
  let app: FastifyInstance;
  let user1Token: string;
  let user2Token: string;

  beforeEach(async () => {
    app = await createApp({
      userRepository: new MockUserRepository(),
      sessionRepository: new MockSessionRepository(),
      postRepository: new MockPostRepository(),
      contactRepository: new MockContactRepository(),
      interactionRepository: new MockInteractionRepository(),
      enableRateLimitInTest: true,
    });
    await app.ready();

    const r1 = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { username: 'rluser1', email: 'rl1@example.com', password: 'password123' },
    });
    user1Token = JSON.parse(r1.body).accessToken;

    const r2 = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { username: 'rluser2', email: 'rl2@example.com', password: 'password123' },
    });
    user2Token = JSON.parse(r2.body).accessToken;
  });

  afterEach(async () => {
    await app.close();
  });

  it('enforces 4 req / 10 min on post creation across /new and / aliases and isolates guest vs user buckets', async () => {
    // Guest submits 4 confessions via alternating /new and / endpoints (shared groupId bucket)
    for (let i = 0; i < 4; i++) {
      const res = await app.inject({
        method: 'POST',
        url: i % 2 === 0 ? '/api/v1/posts/new' : '/api/v1/posts',
        payload: {
          title: `Guest Confession ${i}`,
          content: 'Confession body exceeding minimum character length cleanly.',
          format: 'confession',
        },
      });
      expect(res.statusCode).toBe(201);
    }

    // 5th guest confession on the same IP is rate-limited (429)
    const blockedGuest = await app.inject({
      method: 'POST',
      url: '/api/v1/posts/new',
      payload: {
        title: 'Blocked Confession 5',
        content: 'Confession body exceeding minimum character length cleanly.',
        format: 'confession',
      },
    });
    expect(blockedGuest.statusCode).toBe(429);

    // Authenticated user on same IP still has their own user-scoped post quota (4 req / 10 min)
    for (let i = 0; i < 4; i++) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/posts/new',
        headers: { authorization: `Bearer ${user1Token}` },
        payload: {
          title: `Author Article ${i}`,
          content: 'Technical deep dive exceeding minimum character count cleanly.',
          format: 'article',
        },
      });
      expect(res.statusCode).toBe(201);
    }

    const blockedUser1 = await app.inject({
      method: 'POST',
      url: '/api/v1/posts',
      headers: { authorization: `Bearer ${user1Token}` },
      payload: {
        title: 'Blocked Author Article 5',
        content: 'Technical deep dive exceeding minimum character count cleanly.',
        format: 'article',
      },
    });
    expect(blockedUser1.statusCode).toBe(429);
  });

  it('enforces 15 req / 5 min on comments per userId so shared-IP users stay isolated', async () => {
    const postRes = await app.inject({
      method: 'POST',
      url: '/api/v1/posts/new',
      headers: { authorization: `Bearer ${user1Token}` },
      payload: {
        title: 'Thread Post',
        content: 'Testing comment burst isolation across multiple users on same IP.',
        format: 'article',
      },
    });
    const postId = JSON.parse(postRes.body).post.id;

    for (let i = 0; i < 15; i++) {
      const c = await app.inject({
        method: 'POST',
        url: `/api/v1/posts/${postId}/comments`,
        headers: { authorization: `Bearer ${user1Token}` },
        payload: { content: `Comment number ${i}` },
      });
      expect(c.statusCode).toBe(201);
    }

    const blockedComment = await app.inject({
      method: 'POST',
      url: `/api/v1/posts/${postId}/comments`,
      headers: { authorization: `Bearer ${user1Token}` },
      payload: { content: '16th comment should return 429' },
    });
    expect(blockedComment.statusCode).toBe(429);

    // Second user on exact same IP still succeeds
    const user2Comment = await app.inject({
      method: 'POST',
      url: `/api/v1/posts/${postId}/comments`,
      headers: { authorization: `Bearer ${user2Token}` },
      payload: { content: 'User 2 comment should not share user 1 bucket' },
    });
    expect(user2Comment.statusCode).toBe(201);
  });

  it('keeps pure IP rate limits strict on login regardless of Authorization headers', async () => {
    for (let i = 0; i < 5; i++) {
      await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { authorization: `Bearer ${user1Token}` },
        payload: { email: 'missing@example.com', password: 'wrongpassword' },
      });
    }

    const sixth = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { authorization: `Bearer ${user2Token}` },
      payload: { email: 'missing@example.com', password: 'wrongpassword' },
    });
    expect(sixth.statusCode).toBe(429);
  });
});
