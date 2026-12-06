import type { Post, TutorialTrack, Confession } from './types';

// In the browser, use same-origin `/api` proxy (next.config.mjs rewrites) so HttpOnly refresh cookies work seamlessly.
// On SSR / Node, resolve directly to the backend URL.
const API_BASE =
  typeof window !== 'undefined'
    ? ''
    : (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000').replace(/\/+$/, '');

function getAuthHeader(token?: string | null, hasJsonBody = true): Record<string, string> {
  const headers: Record<string, string> = hasJsonBody ? { 'Content-Type': 'application/json' } : {};
  const resolvedToken = token || (typeof window !== 'undefined' ? localStorage.getItem('token') : null);
  if (resolvedToken) {
    headers['Authorization'] = `Bearer ${resolvedToken}`;
  }
  return headers;
}

function getFetchOptions(token?: string | null, hasJsonBody = false): RequestInit {
  return {
    headers: getAuthHeader(token, hasJsonBody),
    credentials: 'include',
  };
}

export interface AuthUser {
  id?: string;
  name: string;
  username: string;
  email: string;
  role: 'author' | 'admin' | 'user';
  avatar?: string;
  avatarUrl?: string | null;
  bio?: string | null;
}

export interface RefreshSessionResult {
  success: boolean;
  token?: string;
  user?: AuthUser;
}

export interface AdminUserItem {
  id: string;
  name?: string | null;
  username?: string | null;
  email: string;
  role: 'admin' | 'user';
  postsCount?: number;
  _count?: { posts?: number };
  status?: string;
}

export interface RawPostAuthor {
  id?: string;
  name?: string;
  username?: string;
  avatar?: string;
  avatarUrl?: string | null;
  role?: string;
  bio?: string;
}

export interface RawPostMetadata {
  thumbnail?: Post['thumbnail'];
  confessionCategory?: string;
  alias?: string;
  avatarIcon?: string;
  level?: string;
  duration?: string;
  totalSteps?: number;
  completedSteps?: number;
  status?: string;
  lastPracticed?: string;
  [key: string]: unknown;
}

export interface RawPostInput {
  id?: string;
  authorId?: string;
  title?: string;
  slug?: string;
  summary?: string;
  message?: string;
  content?: string | { body?: unknown } | null;
  contentText?: string;
  format?: string;
  category?: string;
  isAnonymous?: boolean;
  author?: RawPostAuthor | null;
  readTime?: string;
  readingTimeMinutes?: number;
  relates?: number;
  clapsCount?: number;
  commentsCount?: number;
  publishedAt?: string | Date | null;
  tags?: string[];
  thumbnail?: Post['thumbnail'];
  alias?: string;
  avatarIcon?: string;
  metadata?: RawPostMetadata | null;
}

export interface RawCommentInput {
  id: string;
  postId: string;
  authorId: string;
  author?: RawPostAuthor | null;
  authorName?: string;
  authorUsername?: string;
  authorAvatar?: string;
  content?: string;
  parentId?: string | null;
  createdAt?: string | Date | null;
  replies?: RawCommentInput[];
}

interface RawSessionInput {
  id: string;
  ipAddress?: string;
  userAgent?: string;
  deviceName?: string;
  deviceType?: string;
  browser?: string;
  os?: string;
  lastActiveAt?: string | Date | null;
  isCurrent?: boolean;
  metadata?: {
    deviceType?: string;
    browser?: string;
    os?: string;
  } | null;
}

function getErrorMessage(err: unknown, fallback?: string): string | undefined {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

let inFlightRefreshPromise: Promise<RefreshSessionResult> | null = null;

function hasActiveSessionHint(token?: string | null): boolean {
  if (token) return true;
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(
      localStorage.getItem('token') ||
        localStorage.getItem('user_data') ||
        localStorage.getItem('pp_session_hint') === '1'
    );
  } catch {
    return false;
  }
}

export async function authorizedFetch(
  url: string,
  init: RequestInit = {},
  token?: string | null,
  hasJsonBody = false,
  deps?: {
    fetcher?: typeof fetch;
    refresher?: () => Promise<RefreshSessionResult>;
  }
): Promise<Response> {
  const doFetch = deps?.fetcher || fetch;
  const doRefresh = deps?.refresher || refreshSession;

  const baseOptions = getFetchOptions(token, hasJsonBody);
  const firstResponse = await doFetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      ...(baseOptions.headers as Record<string, string>),
      ...((init.headers as Record<string, string>) || {}),
    },
  });

  const canAttemptRefresh =
    firstResponse.status === 401 && (Boolean(deps?.refresher) || hasActiveSessionHint(token));

  if (!canAttemptRefresh) {
    return firstResponse;
  }

  const refreshed = await doRefresh();
  if (!refreshed.success || !refreshed.token) {
    return firstResponse;
  }

  const retryOptions = getFetchOptions(refreshed.token, hasJsonBody);
  return doFetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      ...(retryOptions.headers as Record<string, string>),
      ...((init.headers as Record<string, string>) || {}),
    },
  });
}

// ----------------- DATA NORMALIZERS (DB -> CLIENT) -----------------

export function normalizePost(p: RawPostInput): Post {
  if (!p) {
    throw new Error('Cannot normalize null or undefined post');
  }

  const categoryMap: Record<string, 'article' | 'dev-log' | 'tutorial' | 'confession'> = {
    article: 'article',
    dev_log: 'dev-log',
    'dev-log': 'dev-log',
    tutorial: 'tutorial',
    confession: 'confession'
  };

  const defaultAvatar = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=80&q=80';
  const authorData = p.author || {};

  let contentText = '';
  if (typeof p.content === 'string') {
    contentText = p.content;
  } else if (typeof p.content === 'object' && p.content !== null && 'body' in p.content) {
    contentText = String(p.content.body);
  } else {
    contentText = p.contentText || '';
  }

  const formatKey = p.format || p.category || 'article';

  return {
    id: p.id || '',
    title: p.title || 'Untitled Post',
    slug: p.slug || '',
    summary: p.summary || contentText.slice(0, 160),
    content: contentText,
    category: categoryMap[formatKey] || 'article',
    author: {
      id: authorData.id || p.authorId,
      name: authorData.name || (p.isAnonymous ? 'Anonymous Developer' : 'Author'),
      username: authorData.username || (p.isAnonymous ? 'anonymous' : 'author'),
      avatar: authorData.avatar || authorData.avatarUrl || defaultAvatar,
      role: authorData.role || (p.isAnonymous ? 'Verified Dev' : 'Contributor'),
      bio: authorData.bio || ''
    },
    readTime: p.readTime || `${p.readingTimeMinutes || 1} min read`,
    relates: p.relates ?? p.clapsCount ?? 0,
    publishedAt: p.publishedAt
      ? new Date(p.publishedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
      : 'Recently',
    tags: Array.isArray(p.tags) ? p.tags : [],
    thumbnail: p.thumbnail || (p.metadata?.thumbnail ? p.metadata.thumbnail : undefined),
    metadata: p.metadata || {},
  };
}

function extractPostContent(p: RawPostInput): string {
  if (typeof p.content === 'string') return p.content;
  if (typeof p.content === 'object' && p.content !== null && 'body' in p.content) {
    return String(p.content.body);
  }
  return p.contentText || '';
}

export function normalizeConfession(p: RawPostInput): Confession {
  const categoryLabels: Record<string, string> = {
    incidents: 'Incidents & Production',
    imposter: 'Imposter Syndrome',
    career: 'Career & Team',
    latenight: 'Late Night Regrets'
  };

  const cat = (p.metadata?.confessionCategory || p.category || 'incidents') as Confession['category'];
  const validCat: Confession['category'] = ['incidents', 'imposter', 'career', 'latenight'].includes(cat) ? cat : 'incidents';
  const body = extractPostContent(p) || p.summary || p.message || '';

  return {
    id: p.id || '',
    title: p.title || undefined,
    alias: p.metadata?.alias || p.author?.name || p.alias || 'Anonymous Developer',
    avatarIcon: p.metadata?.avatarIcon || p.avatarIcon || 'fox',
    category: validCat,
    categoryLabel: categoryLabels[validCat] || 'Production Confession',
    message: body,
    timeAgo: p.publishedAt
      ? new Date(p.publishedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
      : 'Recently',
    relates: p.relates ?? p.clapsCount ?? 0,
    commentsCount: p.commentsCount ?? 0
  };
}

export function normalizeTutorial(p: RawPostInput): TutorialTrack {
  const meta: RawPostMetadata = p.metadata || {};
  const contentText = extractPostContent(p);

  let headingCount = 0;
  let inFence = false;
  for (const rawLine of contentText.replace(/\r\n/g, '\n').split('\n')) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (!inFence && trimmed.startsWith('## ')) {
      headingCount++;
    }
  }

  const level: TutorialTrack['level'] =
    meta.level === 'Beginner' || meta.level === 'Intermediate' || meta.level === 'Advanced'
      ? meta.level
      : 'Intermediate';
  const status: TutorialTrack['status'] =
    meta.status === 'started' || meta.status === 'completed' || meta.status === 'saved'
      ? meta.status
      : 'saved';

  return {
    id: p.id || '',
    slug: p.slug || '',
    title: p.title || 'Untitled Tutorial',
    description: p.summary || '',
    level,
    duration: meta.duration || `${p.readingTimeMinutes || 15} mins`,
    totalSteps: meta.totalSteps || (headingCount > 0 ? headingCount : 1),
    completedSteps: meta.completedSteps || 0,
    status,
    tags: Array.isArray(p.tags) ? p.tags : ['Engineering'],
    lastPracticed:
      meta.lastPracticed ||
      (p.publishedAt
        ? new Date(p.publishedAt).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            timeZone: 'UTC',
          })
        : undefined),
  };
}

// ----------------- FEEDS & POSTS (DIRECT FROM DB) -----------------

export async function fetchFeed(
  format?: string,
  options?: { authorId?: string; tag?: string; limit?: number }
): Promise<{ featured: Post | null; stories: Post[] }> {
  try {
    const query = new URLSearchParams();
    if (format) query.set('format', format);
    if (options?.authorId) query.set('authorId', options.authorId);
    if (options?.tag) query.set('tag', options.tag);
    query.set('limit', String(options?.limit || 20));
    const qs = query.toString();
    const url = `${API_BASE}/api/post/feed${qs ? `?${qs}` : ''}`;
    const res = await fetch(url, {
      cache: 'no-store',
    });
    if (!res.ok) throw new Error('Backend feed unavailable');
    const data = await res.json();
    const rawPosts: RawPostInput[] = Array.isArray(data) ? data : data.posts || [];
    const stories = rawPosts.map(normalizePost);
    return {
      featured: stories.length > 0 ? stories[0] : null,
      stories: stories.slice(1)
    };
  } catch {
    return {
      featured: null,
      stories: []
    };
  }
}

export async function fetchSpaceFeed(space: string): Promise<Post[]> {
  try {
    const res = await fetch(`${API_BASE}/api/post/spaces/${encodeURIComponent(space)}`, {
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`Space feed for ${space} unavailable`);
    const data = await res.json();
    const rawPosts: RawPostInput[] = data.posts || [];
    return rawPosts.map(normalizePost);
  } catch {
    return [];
  }
}

export async function fetchPostBySlug(slug: string): Promise<Post | null> {
  try {
    const res = await fetch(`${API_BASE}/api/post/slug/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.post ? normalizePost(data.post) : null;
  } catch {
    return null;
  }
}

export async function fetchRandomPost(): Promise<Post | null> {
  try {
    const res = await fetch(`${API_BASE}/api/post/random`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.post ? normalizePost(data.post) : null;
  } catch {
    return null;
  }
}

export async function fetchTutorials(): Promise<TutorialTrack[]> {
  try {
    const res = await fetch(`${API_BASE}/api/post/spaces/tutorials`, {
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = await res.json();
    const rawPosts: RawPostInput[] = data.posts || [];
    return rawPosts.map(normalizeTutorial);
  } catch {
    return [];
  }
}

export async function fetchConfessions(): Promise<Confession[]> {
  try {
    const res = await fetch(`${API_BASE}/api/post/spaces/confessions`, {
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = await res.json();
    const rawPosts: RawPostInput[] = data.posts || [];
    return rawPosts.map(normalizeConfession);
  } catch {
    return [];
  }
}

// ----------------- AUTHOR STUDIO & DRAFTS LIFECYCLE -----------------

export interface CreatePostPayload {
  title: string;
  content: string;
  summary?: string;
  format?: string;
  coverImage?: string;
  isAnonymous?: boolean;
  published?: boolean;
  status?: 'draft' | 'published' | 'archived';
  tags?: string[];
  metadata?: Record<string, unknown>;
}

export async function createPost(
  input: CreatePostPayload,
  token?: string | null
): Promise<{ success: boolean; post?: Post; message?: string }> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/post/new`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      token,
      true
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { success: false, message: data.message || 'Failed to create post' };
    }
    return {
      success: true,
      post: data.post ? normalizePost(data.post) : undefined,
      message: data.message
    };
  } catch (err: unknown) {
    return {
      success: false,
      message: getErrorMessage(err, 'Network error creating post')
    };
  }
}

export async function updatePost(
  id: string,
  input: Partial<CreatePostPayload>,
  token?: string | null
): Promise<{ success: boolean; post?: Post; message?: string }> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/post/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(input),
      },
      token,
      true
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { success: false, message: data.message || 'Failed to update post' };
    }
    return {
      success: true,
      post: data.post ? normalizePost(data.post) : undefined,
      message: data.message
    };
  } catch (err: unknown) {
    return {
      success: false,
      message: getErrorMessage(err, 'Network error updating post')
    };
  }
}

export async function fetchAuthorDrafts(token?: string | null): Promise<Post[]> {
  try {
    const res = await authorizedFetch(`${API_BASE}/api/post/drafts`, {}, token, false);
    if (!res.ok) return [];
    const data = await res.json().catch(() => ({}));
    const rawDrafts: RawPostInput[] = data.drafts || [];
    return rawDrafts.map(normalizePost);
  } catch {
    return [];
  }
}

export async function fetchPostForEdit(id: string, token?: string | null): Promise<Post | null> {
  try {
    const res = await authorizedFetch(`${API_BASE}/api/post/${encodeURIComponent(id)}/edit`, {}, token, false);
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return data.post ? normalizePost(data.post) : null;
  } catch {
    return null;
  }
}

export async function publishPost(id: string, token?: string | null): Promise<boolean> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/post/${encodeURIComponent(id)}/publish`,
      { method: 'POST' },
      token,
      false
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function unpublishPost(id: string, token?: string | null): Promise<boolean> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/post/${encodeURIComponent(id)}/unpublish`,
      { method: 'POST' },
      token,
      false
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function deletePost(id: string, token?: string | null): Promise<boolean> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/post/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token,
      false
    );
    return res.ok;
  } catch {
    return false;
  }
}

export interface TagItem {
  id: string;
  name: string;
  slug: string;
  description?: string;
  postsCount: number;
}

export async function fetchTags(): Promise<TagItem[]> {
  try {
    const res = await fetch(`${API_BASE}/api/tags`, {
      next: { revalidate: 120 }
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.tags || [];
  } catch {
    return [];
  }
}

// ----------------- AUTHENTICATION -----------------

export async function loginUser(
  body: { email?: string; username?: string; password?: string; role?: string }
): Promise<{ success: boolean; token?: string; user?: AuthUser; message?: string }> {
  try {
    const endpoint = body.role === 'admin' ? `${API_BASE}/api/admin/login` : `${API_BASE}/api/auth/login`;
    const payload = body.role === 'admin'
      ? { username: body.username || body.email, password: body.password }
      : { email: body.email || body.username, password: body.password };
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      const defaultAvatar = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=80&q=80';
      const user: AuthUser = data.user
        ? { ...data.user, avatar: data.user.avatar || data.user.avatarUrl || defaultAvatar }
        : {
            name: body.role === 'admin' ? 'Security Admin' : (body.email?.split('@')[0] || 'User'),
            username: body.role === 'admin' ? 'admin' : (body.email?.split('@')[0] || 'user'),
            email: body.email || '',
            role: body.role === 'admin' ? 'admin' : 'author',
            avatar: defaultAvatar,
          };
      return { success: true, token: data.accessToken || data.token, user, message: data.message };
    }
    return { success: false, message: data.message || 'Login failed' };
  } catch (err: unknown) {
    return { success: false, message: getErrorMessage(err, 'Network error during login') };
  }
}

export async function registerUser(
  body: { name?: string; username: string; email: string; phone?: string; password?: string; privacyPolicyAccepted?: boolean }
): Promise<{ success: boolean; token?: string; user?: AuthUser; message?: string }> {
  try {
    const res = await fetch(`${API_BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        username: body.username,
        email: body.email,
        ...(body.phone ? { phone: body.phone } : {}),
        password: body.password,
      })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      const defaultAvatar = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=80&q=80';
      const user: AuthUser = data.user
        ? { ...data.user, avatar: data.user.avatar || data.user.avatarUrl || defaultAvatar }
        : {
            name: body.name || body.username,
            username: body.username,
            email: body.email,
            role: 'user',
            avatar: defaultAvatar,
          };
      return { success: true, token: data.accessToken || data.token, user, message: data.message };
    }
    return { success: false, message: data.message || 'Registration failed' };
  } catch (err: unknown) {
    return { success: false, message: getErrorMessage(err, 'Network error during registration') };
  }
}

export function refreshSession(): Promise<RefreshSessionResult> {
  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }

  inFlightRefreshPromise = (async (): Promise<RefreshSessionResult> => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (typeof window !== 'undefined' && res.status === 401) {
          try {
            localStorage.removeItem('token');
            localStorage.removeItem('user_data');
            localStorage.removeItem('user_role');
            localStorage.removeItem('pp_session_hint');
          } catch {}
          window.dispatchEvent(new Event('pp:auth-expired'));
        }
        return { success: false };
      }

      const defaultAvatar = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=80&q=80';
      const user = data.user
        ? { ...data.user, avatar: data.user.avatar || data.user.avatarUrl || defaultAvatar }
        : undefined;
      const newToken = data.accessToken || data.token;

      if (typeof window !== 'undefined' && newToken) {
        try {
          localStorage.setItem('token', newToken);
          if (user) {
            localStorage.setItem('user_data', JSON.stringify(user));
            localStorage.setItem('user_role', user.role);
          }
          localStorage.setItem('pp_session_hint', '1');
        } catch {}
        window.dispatchEvent(
          new CustomEvent('pp:auth-refreshed', { detail: { token: newToken, user } })
        );
      }

      return { success: Boolean(newToken), token: newToken, user };
    } catch {
      return { success: false };
    } finally {
      inFlightRefreshPromise = null;
    }
  })();

  return inFlightRefreshPromise;
}

export async function logoutSession(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/api/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function requestPasswordReset(
  email: string
): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API_BASE}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim().toLowerCase() }),
    });
    const data = await res.json().catch(() => ({}));
    return {
      success: res.ok,
      message: data.message || (res.ok ? 'Reset instructions sent.' : 'Unable to request password reset.'),
    };
  } catch {
    return { success: false, message: 'Network error while requesting password reset.' };
  }
}

export async function resetPassword(
  token: string,
  password: string
): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API_BASE}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, password }),
    });
    const data = await res.json().catch(() => ({}));
    return {
      success: res.ok,
      message: data.message || (res.ok ? 'Password reset successful.' : 'Reset token is invalid or expired.'),
    };
  } catch {
    return { success: false, message: 'Network error while resetting password.' };
  }
}

// ----------------- INTERACTIONS: CLAPS & BOOKMARKS -----------------

export async function clapPost(
  postId: string,
  claps: number = 1,
  token?: string | null
): Promise<{ success: boolean; totalClaps?: number; userClaps?: number; message?: string }> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/posts/${encodeURIComponent(postId)}/clap`,
      {
        method: 'POST',
        body: JSON.stringify({ increment: Math.max(1, Math.min(50, claps)) }),
      },
      token,
      true
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { success: false, message: data.message || 'Failed to record clap' };
    return { success: true, totalClaps: data.totalClaps, userClaps: data.userClaps };
  } catch (err: unknown) {
    return { success: false, message: getErrorMessage(err) };
  }
}

export async function toggleBookmark(
  postId: string,
  token?: string | null
): Promise<{ success: boolean; bookmarked: boolean; message?: string }> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/posts/${encodeURIComponent(postId)}/bookmark`,
      { method: 'POST' },
      token,
      false
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { success: false, bookmarked: false, message: data.message || 'Failed to toggle bookmark' };
    return { success: true, bookmarked: Boolean(data.bookmarked) };
  } catch (err: unknown) {
    return { success: false, bookmarked: false, message: getErrorMessage(err) };
  }
}

export interface UserInteractionsStatus {
  clapsByPostId: Record<string, number>;
  bookmarkedPostIds: string[];
  followingAuthor?: boolean;
}

export async function fetchInteractionStatus(
  postIds: string[],
  authorId?: string | null,
  token?: string | null
): Promise<UserInteractionsStatus | null> {
  if (!hasActiveSessionHint(token)) {
    return null;
  }
  const cleanPostIds = postIds.filter((id) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
  );
  if (cleanPostIds.length === 0 && !authorId) {
    return null;
  }

  try {
    const query = new URLSearchParams();
    if (cleanPostIds.length > 0) {
      query.set('postIds', cleanPostIds.slice(0, 50).join(','));
    }
    if (authorId) {
      query.set('authorId', authorId);
    }
    const res = await authorizedFetch(
      `${API_BASE}/api/interactions/status?${query.toString()}`,
      { cache: 'no-store' },
      token,
      false
    );
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return {
      clapsByPostId: data.clapsByPostId || {},
      bookmarkedPostIds: Array.isArray(data.bookmarkedPostIds) ? data.bookmarkedPostIds : [],
      ...(typeof data.followingAuthor === 'boolean' ? { followingAuthor: data.followingAuthor } : {}),
    };
  } catch {
    return null;
  }
}

export async function fetchBookmarks(token?: string | null): Promise<Post[]> {
  try {
    const res = await authorizedFetch(`${API_BASE}/api/bookmarks`, {}, token, false);
    if (!res.ok) return [];
    const data = await res.json().catch(() => ({}));
    const rawBookmarks: RawPostInput[] = data.bookmarks || [];
    return rawBookmarks.map(normalizePost);
  } catch {
    return [];
  }
}

// ----------------- COMMENTS & DISCUSSIONS -----------------

export interface CommentItem {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatar?: string;
  content: string;
  parentId?: string | null;
  createdAt: string;
  replies?: CommentItem[];
}

export function normalizeComment(c: RawCommentInput): CommentItem {
  const defaultAvatar = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=80&q=80';
  const authorObj = c.author || {};
  const formattedDate = c.createdAt
    ? new Date(c.createdAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : 'Just now';

  return {
    id: c.id,
    postId: c.postId,
    authorId: c.authorId,
    authorName: authorObj.name || c.authorName || authorObj.username || c.authorUsername || 'Developer',
    authorUsername: authorObj.username || c.authorUsername || 'developer',
    authorAvatar: authorObj.avatarUrl || authorObj.avatar || c.authorAvatar || defaultAvatar,
    content: c.content || '',
    parentId: c.parentId || null,
    createdAt: formattedDate,
    replies: Array.isArray(c.replies) ? c.replies.map(normalizeComment) : [],
  };
}

export async function fetchComments(postId: string): Promise<CommentItem[]> {
  try {
    const res = await fetch(`${API_BASE}/api/posts/${encodeURIComponent(postId)}/comments`, {
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => ({}));
    const rawComments: RawCommentInput[] = data.comments || [];
    return rawComments.map(normalizeComment);
  } catch {
    return [];
  }
}

export async function addComment(
  postId: string,
  content: string,
  parentId?: string | null,
  token?: string | null
): Promise<{ success: boolean; comment?: CommentItem; message?: string }> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/posts/${encodeURIComponent(postId)}/comments`,
      {
        method: 'POST',
        body: JSON.stringify({ content, parentId }),
      },
      token,
      true
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { success: false, message: data.message || 'Failed to post comment' };
    return {
      success: true,
      comment: data.comment ? normalizeComment(data.comment) : undefined,
      message: data.message,
    };
  } catch (err: unknown) {
    return { success: false, message: getErrorMessage(err, 'Network error posting comment') };
  }
}

export async function deleteComment(commentId: string, token?: string | null): Promise<boolean> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/comments/${encodeURIComponent(commentId)}`,
      { method: 'DELETE' },
      token,
      false
    );
    return res.ok;
  } catch {
    return false;
  }
}

// ----------------- AUTHOR FOLLOWS & SESSIONS -----------------

export async function toggleFollow(
  userId: string,
  token?: string | null
): Promise<{ success: boolean; following: boolean; message?: string }> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/users/${encodeURIComponent(userId)}/follow`,
      { method: 'POST' },
      token,
      false
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { success: false, following: false, message: data.message || 'Failed to update follow status' };
    }
    return { success: true, following: Boolean(data.following) };
  } catch (err: unknown) {
    return { success: false, following: false, message: getErrorMessage(err) };
  }
}

export async function fetchFollowingFeed(token?: string | null): Promise<Post[]> {
  try {
    const res = await authorizedFetch(`${API_BASE}/api/posts/feed/following`, {}, token, false);
    if (!res.ok) return [];
    const data = await res.json().catch(() => ({}));
    const rawPosts: RawPostInput[] = data.posts || [];
    return rawPosts.map(normalizePost);
  } catch {
    return [];
  }
}

export interface DeviceSession {
  id: string;
  ipAddress: string;
  userAgent: string;
  deviceName?: string;
  deviceType: string;
  browser: string;
  os: string;
  lastActiveAt: string;
  isCurrent: boolean;
}

export async function fetchActiveSessions(token?: string | null): Promise<DeviceSession[]> {
  try {
    const res = await authorizedFetch(`${API_BASE}/api/auth/sessions`, {}, token, false);
    if (!res.ok) return [];
    const data = await res.json().catch(() => ({}));
    const rawSessions: RawSessionInput[] = data.sessions || [];
    return rawSessions.map((s) => {
      const meta = s.metadata || {};
      return {
        id: s.id,
        ipAddress: s.ipAddress || 'Unknown IP',
        userAgent: s.userAgent || '',
        deviceName: s.deviceName || undefined,
        deviceType: String(meta.deviceType || s.deviceType || 'desktop').toLowerCase(),
        browser: meta.browser || s.browser || 'Unknown Browser',
        os: meta.os || s.os || 'Unknown OS',
        lastActiveAt: s.lastActiveAt
          ? new Date(s.lastActiveAt).toLocaleString('en-US', {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })
          : 'Active recently',
        isCurrent: Boolean(s.isCurrent),
      };
    });
  } catch {
    return [];
  }
}

export async function revokeSession(sessionId: string, token?: string | null): Promise<boolean> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/auth/sessions/${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' },
      token,
      false
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function revokeOtherSessions(token?: string | null): Promise<boolean> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/auth/sessions/other`,
      { method: 'DELETE' },
      token,
      false
    );
    return res.ok;
  } catch {
    return false;
  }
}

// ----------------- ANALYTICS & ACTIVITY HEATMAP -----------------

export interface ActivityDay {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface ActivityHeatmapData {
  days: ActivityDay[];
  totalContributions: number;
  currentStreak: number;
  longestStreak: number;
}

export interface UserProfile {
  id: string;
  username: string;
  name: string;
  bio?: string | null;
  avatarUrl?: string | null;
  role: string;
  isPrivate?: boolean;
  isOwner?: boolean;
  followersCount?: number;
  followingCount?: number;
  storiesCount?: number;
  createdAt?: string;
}

export async function fetchUserProfile(
  username: string,
  token?: string | null
): Promise<UserProfile | null> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/user/${encodeURIComponent(username)}`,
      { cache: 'no-store' },
      token,
      false
    );
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return data.profile || null;
  } catch {
    return null;
  }
}

export async function updateUserProfile(
  data: { name?: string; bio?: string | null; avatarUrl?: string | null },
  token?: string | null
): Promise<{ success: boolean; profile?: UserProfile; message?: string }> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/user/me/profile`,
      {
        method: 'PATCH',
        body: JSON.stringify(data),
      },
      token,
      true
    );
    const result = await res.json().catch(() => ({}));
    if (res.ok) {
      return { success: true, profile: result.profile, message: result.message };
    }
    return { success: false, message: result.message || 'Failed to update profile' };
  } catch (err: unknown) {
    return { success: false, message: getErrorMessage(err, 'Network error updating profile') };
  }
}

export interface UserPreferences {
  privacy: {
    isPrivate: boolean;
    showActivityHeatmap: boolean;
    showFollowersList: boolean;
    showReadingList: boolean;
  };
  appearance: {
    theme: 'system' | 'light' | 'dark';
    fontFamily: 'sans' | 'serif' | 'mono';
    codeLigatures: boolean;
  };
  notifications: {
    emailDigest: boolean;
    newFollower: boolean;
    newComment: boolean;
  };
}

export async function fetchUserPreferences(token?: string | null): Promise<UserPreferences | null> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/user/me/preferences`,
      { cache: 'no-store' },
      token,
      false
    );
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return data.preferences || null;
  } catch {
    return null;
  }
}

export async function updateUserPreferences(
  prefs: Partial<{
    privacy: Partial<UserPreferences['privacy']>;
    appearance: Partial<UserPreferences['appearance']>;
    notifications: Partial<UserPreferences['notifications']>;
  }>,
  token?: string | null
): Promise<{ success: boolean; preferences?: UserPreferences; message?: string }> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/user/me/preferences`,
      {
        method: 'PATCH',
        body: JSON.stringify(prefs),
      },
      token,
      true
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { success: false, message: data.message || 'Failed to update preferences' };
    }
    return { success: true, preferences: data.preferences, message: data.message };
  } catch (err: unknown) {
    return { success: false, message: getErrorMessage(err, 'Network error updating preferences') };
  }
}

export async function fetchUserActivity(
  username: string,
  token?: string | null
): Promise<ActivityHeatmapData> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/users/${encodeURIComponent(username)}/activity`,
      { cache: 'no-store' },
      token,
      false
    );
    if (!res.ok) throw new Error('User activity not found');
    const data = await res.json().catch(() => ({}));
    if (data.activity) return data.activity;
  } catch {}

  return {
    days: [],
    totalContributions: 0,
    currentStreak: 0,
    longestStreak: 0
  };
}

// ----------------- AUTHOR TELEMETRY & ADMIN METRICS -----------------

export interface StoryMetric {
  id: string;
  title: string;
  slug: string;
  format: string;
  status: string;
  viewsCount: number;
  clapsCount: number;
  publishedAt?: string | null;
  createdAt?: string;
}

export interface AuthorTelemetry {
  totalViews: number;
  totalClaps: number;
  totalFollowers: number;
  publishedPushesCount: number;
  draftsCount: number;
  avgRetentionRate: number;
  recentStories: StoryMetric[];
}

export async function fetchAuthorTelemetry(token?: string | null): Promise<AuthorTelemetry> {
  try {
    const res = await authorizedFetch(`${API_BASE}/api/analytics/author`, {}, token, false);
    if (!res.ok) throw new Error('Author telemetry failed');
    const data = await res.json().catch(() => ({}));
    if (data.telemetry) return data.telemetry;
  } catch {}

  return {
    totalViews: 0,
    totalClaps: 0,
    totalFollowers: 0,
    publishedPushesCount: 0,
    draftsCount: 0,
    avgRetentionRate: 0,
    recentStories: []
  };
}

export interface PlatformStats {
  totalUsers: number;
  totalPosts: number;
  totalPublishedPosts: number;
  totalDrafts: number;
  totalConfessions: number;
  totalComments: number;
  totalClaps: number;
}

export async function fetchPlatformStats(token?: string | null): Promise<PlatformStats> {
  try {
    const res = await authorizedFetch(`${API_BASE}/api/admin/stats`, {}, token, false);
    if (!res.ok) throw new Error('Platform stats failed');
    const data = await res.json().catch(() => ({}));
    if (data.stats) return data.stats;
  } catch {}

  return {
    totalUsers: 0,
    totalPosts: 0,
    totalPublishedPosts: 0,
    totalDrafts: 0,
    totalConfessions: 0,
    totalComments: 0,
    totalClaps: 0
  };
}

export async function fetchAdminUsers(token?: string | null): Promise<AdminUserItem[]> {
  try {
    const res = await authorizedFetch(`${API_BASE}/api/admin/users`, {}, token, false);
    if (!res.ok) return [];
    const data = await res.json().catch(() => ({}));
    return Array.isArray(data.users) ? data.users : [];
  } catch {
    return [];
  }
}

export async function deleteAdminUser(userId: string, token?: string | null): Promise<boolean> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/admin/${encodeURIComponent(userId)}/delete/user`,
      { method: 'DELETE' },
      token,
      false
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function updateUserRole(
  userId: string,
  role: 'admin' | 'user',
  token?: string | null
): Promise<boolean> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/admin/users/${encodeURIComponent(userId)}/role`,
      {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      },
      token,
      true
    );
    return res.ok;
  } catch {
    return false;
  }
}

export interface AdminReport {
  id: string;
  postId: string;
  postTitle: string;
  postSlug: string;
  postFormat: string;
  reporterUsername: string;
  reason: string;
  status: string;
  createdAt: string;
}

export async function reportPost(
  postId: string,
  reason: string,
  token?: string | null
): Promise<{ success: boolean; message: string }> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/posts/${encodeURIComponent(postId)}/report`,
      {
        method: 'POST',
        body: JSON.stringify({ reason: reason.trim() }),
      },
      token,
      true
    );
    const data = await res.json().catch(() => ({}));
    return {
      success: res.ok,
      message: data.message || (res.ok ? 'Report submitted for moderator review.' : 'Unable to submit report.'),
    };
  } catch {
    return { success: false, message: 'Network error submitting report.' };
  }
}

export async function fetchAdminReports(token?: string | null): Promise<AdminReport[]> {
  try {
    const res = await authorizedFetch(`${API_BASE}/api/admin/reports`, {}, token, false);
    if (!res.ok) return [];
    const data = await res.json().catch(() => ({}));
    return Array.isArray(data.reports) ? data.reports : [];
  } catch {
    return [];
  }
}

export async function resolveAdminReport(
  reportId: string,
  action: 'dismiss' | 'redact',
  token?: string | null
): Promise<{ success: boolean; message?: string }> {
  try {
    const res = await authorizedFetch(
      `${API_BASE}/api/admin/reports/${encodeURIComponent(reportId)}/resolve`,
      {
        method: 'POST',
        body: JSON.stringify({ action }),
      },
      token,
      true
    );
    const data = await res.json().catch(() => ({}));
    return { success: res.ok, message: data.message };
  } catch {
    return { success: false, message: 'Network error resolving report.' };
  }
}
