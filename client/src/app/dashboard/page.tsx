'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { buildAuthHref, getCurrentRelativeUrl } from '@/lib/redirect-utils';
import {
  fetchBookmarks,
  toggleBookmark,
  fetchAuthorTelemetry,
  AuthorTelemetry,
  fetchPlatformStats,
  PlatformStats,
  fetchAdminUsers,
  updateUserRole,
  fetchAdminReports,
  resolveAdminReport
} from '@/lib/api';
import { Post } from '@/lib/types';
import { useToast } from '@/Components/ToastProvider';

interface AdminUser {
  id: string;
  name?: string | null;
  username?: string | null;
  email: string;
  role: 'admin' | 'user';
  postsCount?: number;
  _count?: { posts?: number };
  status?: string;
}

interface FlaggedItem {
  id: string;
  type: string;
  title: string;
  reason: string;
  reportedBy: string;
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, token, isAuthenticated, isLoading } = useAuth();
  const { toast } = useToast();
  const [roleOverride, setRoleOverride] = useState<'author' | 'admin' | null>(null);
  const activeRole: 'author' | 'admin' = user?.role === 'admin' ? (roleOverride ?? 'admin') : 'author';
  const [savedBookmarks, setSavedBookmarks] = useState<Post[]>([]);
  const [telemetry, setTelemetry] = useState<AuthorTelemetry | null>(null);
  const [platformStats, setPlatformStats] = useState<PlatformStats | null>(null);
  const [usersList, setUsersList] = useState<AdminUser[]>([]);
  const [flaggedQueue, setFlaggedQueue] = useState<FlaggedItem[]>([]);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace(buildAuthHref('/login', getCurrentRelativeUrl()));
    }
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    if (!isAuthenticated) return;

    if (user?.role === 'admin') {
      fetchAdminUsers(token).then(setUsersList);
      fetchPlatformStats(token).then(setPlatformStats);
      fetchAdminReports(token).then((reports) =>
        setFlaggedQueue(
          reports.map((r) => ({
            id: r.id,
            type: r.postFormat,
            title: r.postTitle,
            reason: r.reason,
            reportedBy: r.reporterUsername,
          }))
        )
      );
    }

    fetchBookmarks(token).then(setSavedBookmarks);
    fetchAuthorTelemetry(token).then(setTelemetry);
  }, [user, token, isAuthenticated]);

  const handleRemoveBookmark = async (id: string, slug: string) => {
    await toggleBookmark(id, token);
    setSavedBookmarks(prev => prev.filter(b => b.id !== id && b.slug !== slug));
  };

  const toggleUserRole = async (id: string) => {
    const target = usersList.find(u => u.id === id);
    if (!target) return;
    const previousRole = target.role;
    const newRole: 'admin' | 'user' = previousRole === 'admin' ? 'user' : 'admin';

    setActionError('');
    setUsersList(prev =>
      prev.map(u => (u.id === id ? { ...u, role: newRole } : u))
    );

    const ok = await updateUserRole(id, newRole, token);
    if (!ok) {
      setUsersList(prev =>
        prev.map(u => (u.id === id ? { ...u, role: previousRole } : u))
      );
      setActionError('Failed to update user role. Please verify administrator permissions.');
    }
  };

  const handleResolveReport = async (id: string, action: 'dismiss' | 'redact') => {
    const previous = flaggedQueue;
    setFlaggedQueue(prev => prev.filter(r => r.id !== id));
    const res = await resolveAdminReport(id, action, token);
    if (!res.success) {
      setFlaggedQueue(previous);
      toast.error(res.message || 'Unable to resolve moderation report.');
      return;
    }
    toast.success(action === 'redact' ? 'Post redacted and removed from public feeds.' : 'Report dismissed.');
    if (action === 'redact') {
      fetchPlatformStats(token).then(setPlatformStats);
    }
  };

  if (isLoading || !isAuthenticated) {
    return (
      <main className="page-wrapper">
        <div className="container" style={{ padding: 'var(--space-12) 0', textAlign: 'center' }}>
          <div style={{ fontSize: '1.25rem', color: 'var(--text-muted)' }}>Loading developer dashboard...</div>
        </div>
      </main>
    );
  }

  return (
    <main className="page-wrapper">
      <div className="container">

        {/* TOP ROLE SWITCHER & IDENTITY BAR */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 'var(--space-4) var(--space-6)',
            backgroundColor: 'var(--bg-card)',
            border: '1px solid var(--border-card)',
            borderRadius: 'var(--radius-xl)',
            marginBottom: 'var(--space-6)',
            flexWrap: 'wrap',
            gap: 'var(--space-4)',
            boxShadow: 'var(--shadow-sm)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)' }}>
            <img
              src={user?.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=80&q=80"}
              alt={user?.name || "Author"}
              style={{ width: '2.75rem', height: '2.75rem', borderRadius: 'var(--radius-full)', border: '2px solid var(--brand-terracotta)' }}
            />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--text-main)' }}>{user?.name || 'Author'}</span>
                <span className="text-muted" style={{ fontSize: '0.85rem' }}>@{user?.username || 'user'}</span>
                {activeRole === 'author' ? (
                  <span className="badge badge-dev" style={{ fontSize: '0.75rem' }}>
                    Specified Role: Author / Contributor
                  </span>
                ) : (
                  <span className="badge badge-tutorial" style={{ fontSize: '0.75rem', backgroundColor: 'rgba(99, 102, 241, 0.12)', color: 'var(--accent-indigo)' }}>
                    Specified Role: Platform Administrator
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                {activeRole === 'author'
                  ? 'Author permissions: Create, edit, and push dev logs, articles, and masterclasses.'
                  : 'Admin permissions: Moderate content, manage users and roles, audit system telemetry.'}
              </div>
            </div>
          </div>

          {/* Segmented Role Workspace Toggle (Only available to Platform Administrators) */}
          {user?.role === 'admin' && (
            <div
              style={{
                display: 'flex',
                gap: '0.25rem',
                backgroundColor: 'var(--bg-subtle)',
                padding: '0.25rem',
                borderRadius: 'var(--radius-full)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <button
                onClick={() => setRoleOverride('author')}
                style={{
                  border: 'none',
                  background: activeRole === 'author' ? 'var(--brand-terracotta)' : 'transparent',
                  color: activeRole === 'author' ? '#ffffff' : 'var(--text-secondary)',
                  fontWeight: activeRole === 'author' ? 700 : 500,
                  padding: '0.45rem 1rem',
                  borderRadius: 'var(--radius-full)',
                  fontSize: '0.825rem',
                  cursor: 'pointer',
                  transition: 'all var(--transition-fast)'
                }}
              >
                Author Workspace
              </button>
              <button
                onClick={() => setRoleOverride('admin')}
                style={{
                  border: 'none',
                  background: activeRole === 'admin' ? 'var(--accent-indigo)' : 'transparent',
                  color: activeRole === 'admin' ? '#ffffff' : 'var(--text-secondary)',
                  fontWeight: activeRole === 'admin' ? 700 : 500,
                  padding: '0.45rem 1rem',
                  borderRadius: 'var(--radius-full)',
                  fontSize: '0.825rem',
                  cursor: 'pointer',
                  transition: 'all var(--transition-fast)'
                }}
              >
                Platform Admin Workspace
              </button>
            </div>
          )}
        </div>

        {/* ----------------- 1. AUTHOR WORKSPACE VIEW ----------------- */}
        {activeRole === 'author' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-6)', flexWrap: 'wrap', gap: 'var(--space-4)' }}>
              <div>
                <h1 className="title-page" style={{ fontSize: '1.75rem', margin: 0 }}>Author Studio &amp; Telemetry</h1>
                <p className="text-secondary" style={{ fontSize: '0.925rem', marginTop: '0.25rem' }}>
                  Monitoring personal reads, audience retention, and active draft pushes.
                </p>
              </div>
              <Link href="/studio" className="btn btn-primary btn-sm" style={{ borderRadius: 'var(--radius-full)' }}>
                <span className="icon icon-sm">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                </span>
                <span>Write a Push</span>
              </Link>
            </div>

            {/* Author KPI Cards */}
            <div className="insights-overview-grid" style={{ marginBottom: 'var(--space-6)' }}>
              <div className="metric-tile">
                <div className="metric-tile-title">Total Story Views</div>
                <div className="metric-tile-number" style={{ color: 'var(--brand-terracotta)' }}>
                  {telemetry ? (telemetry.totalViews >= 1000 ? `${(telemetry.totalViews / 1000).toFixed(1)}K` : telemetry.totalViews.toLocaleString()) : '—'}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Across your published spaces</div>
              </div>

              <div className="metric-tile">
                <div className="metric-tile-title">Total Reader Claps</div>
                <div className="metric-tile-number">
                  {telemetry ? telemetry.totalClaps.toLocaleString() : '—'}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Cumulative reader appreciation</div>
              </div>

              <div className="metric-tile">
                <div className="metric-tile-title">Active Followers</div>
                <div className="metric-tile-number">
                  {telemetry ? telemetry.totalFollowers.toLocaleString() : '—'}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Developers following your work</div>
              </div>

              <div className="metric-tile">
                <div className="metric-tile-title">Avg. Reader Retention</div>
                <div className="metric-tile-number" style={{ color: 'var(--brand-terracotta)' }}>
                  {telemetry ? `${telemetry.avgRetentionRate}%` : '—'}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Estimated read-through score</div>
              </div>
            </div>

            {/* Author Pushes Table */}
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-4)' }}>
                <h2 className="title-section" style={{ fontSize: '1.15rem', margin: 0 }}>My Published &amp; Pending Pushes</h2>
                <span className="badge badge-neutral">
                  {telemetry ? `${telemetry.recentStories.length} ${telemetry.recentStories.length === 1 ? 'entry' : 'entries'}` : 'Loading...'}
                </span>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--border-subtle)', textAlign: 'left', color: 'var(--text-muted)', fontSize: '0.775rem' }}>
                      <th style={{ padding: '0.75rem 0.5rem' }}>TITLE</th>
                      <th style={{ padding: '0.75rem 0.5rem' }}>SPACE</th>
                      <th style={{ padding: '0.75rem 0.5rem' }}>STATUS</th>
                      <th style={{ padding: '0.75rem 0.5rem' }}>VIEWS</th>
                      <th style={{ padding: '0.75rem 0.5rem', textAlign: 'right' }}>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {telemetry && telemetry.recentStories.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ padding: '1.25rem 0.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                          No pushes created yet.{' '}
                          <Link href="/studio" style={{ color: 'var(--brand-terracotta)', fontWeight: 600 }}>
                            Open Author Studio &rarr;
                          </Link>
                        </td>
                      </tr>
                    ) : (
                      (telemetry?.recentStories || []).map(st => (
                        <tr key={st.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ padding: '0.85rem 0.5rem', fontWeight: 600 }}>
                            {st.status === 'published' ? (
                              <Link href={`/${st.format === 'dev_log' ? 'dev-logs' : st.format === 'tutorial' ? 'tutorials' : 'articles'}/${st.slug}`} style={{ color: 'var(--text-main)' }}>
                                {st.title}
                              </Link>
                            ) : (
                              <span style={{ color: 'var(--text-secondary)' }}>{st.title}</span>
                            )}
                          </td>
                          <td style={{ padding: '0.85rem 0.5rem' }}>
                            <span className={`badge ${st.format.includes('dev') ? 'badge-dev' : st.format.includes('tut') ? 'badge-tutorial' : 'badge-neutral'}`}>
                              {st.format}
                            </span>
                          </td>
                          <td style={{ padding: '0.85rem 0.5rem' }}>
                            <span className={`badge ${st.status === 'published' ? 'badge-tutorial' : 'badge-neutral'}`}>
                              {st.status}
                            </span>
                          </td>
                          <td style={{ padding: '0.85rem 0.5rem' }}>
                            {st.viewsCount > 0 ? st.viewsCount.toLocaleString() : '—'}
                          </td>
                          <td style={{ padding: '0.85rem 0.5rem', textAlign: 'right' }}>
                            <Link href={`/studio?id=${encodeURIComponent(st.id)}`} className={`btn ${st.status === 'published' ? 'btn-secondary' : 'btn-primary'} btn-sm`} style={{ padding: '0.2rem 0.6rem' }}>
                              {st.status === 'published' ? 'Edit' : 'Resume'}
                            </Link>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Saved Bookmarks / Reading List */}
            <div className="card" style={{ padding: 'var(--space-6)', marginTop: 'var(--space-6)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-4)' }}>
                <div>
                  <h2 className="title-section" style={{ fontSize: '1.15rem', margin: 0 }}>Saved Reading List (Bookmarks)</h2>
                  <p className="text-secondary" style={{ fontSize: '0.8rem', margin: '0.2rem 0 0' }}>Stories and RFCs bookmarked for offline deep reading.</p>
                </div>
                <span className="badge badge-dev">{savedBookmarks.length} saved</span>
              </div>

              {savedBookmarks.length === 0 ? (
                <div style={{ padding: 'var(--space-6)', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                  No saved bookmarks yet. Explore <Link href="/articles" style={{ color: 'var(--brand-terracotta)', fontWeight: 600 }}>Articles</Link> or <Link href="/dev-logs" style={{ color: 'var(--brand-terracotta)', fontWeight: 600 }}>Dev Logs</Link> and click &quot;Bookmark&quot; to save for later.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                  {savedBookmarks.map(story => {
                    const storyHref =
                      story.category === 'dev-log'
                        ? `/dev-logs/${story.slug}`
                        : story.category === 'tutorial'
                        ? `/tutorials/${story.slug}`
                        : story.category === 'confession'
                        ? '/confessions'
                        : `/articles/${story.slug}`;
                    return (
                    <div
                      key={story.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: 'var(--space-3) var(--space-4)',
                        backgroundColor: 'var(--bg-subtle)',
                        borderRadius: 'var(--radius-md)',
                        gap: 'var(--space-4)'
                      }}
                    >
                      <div>
                        <Link
                          href={storyHref}
                          style={{ fontWeight: 600, fontSize: '0.925rem', color: 'var(--text-main)', textDecoration: 'none' }}
                        >
                          {story.title}
                        </Link>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                          By {story.author.name} • {story.readTime} • {story.category}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                        <Link
                          href={storyHref}
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '0.25rem 0.65rem', borderRadius: 'var(--radius-full)' }}
                        >
                          Read
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleRemoveBookmark(story.id, story.slug)}
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--accent-rose)', padding: '0.25rem 0.5rem' }}
                          title="Remove bookmark"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>

          </div>
        )}

        {/* ----------------- 2. ADMINISTRATOR WORKSPACE VIEW ----------------- */}
        {activeRole === 'admin' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-6)', flexWrap: 'wrap', gap: 'var(--space-4)' }}>
              <div>
                <h1 className="title-page" style={{ fontSize: '1.75rem', margin: 0 }}>Platform Administration</h1>
                <p className="text-secondary" style={{ fontSize: '0.925rem', marginTop: '0.25rem' }}>
                  Managing user roles, system health, audit events, and content moderation queues.
                </p>
              </div>
              <span className="badge badge-tutorial" style={{ backgroundColor: 'rgba(99, 102, 241, 0.12)', color: 'var(--accent-indigo)', fontSize: '0.85rem', padding: '0.4rem 0.8rem' }}>
                {platformStats ? 'Live Platform Telemetry' : 'Loading Telemetry...'}
              </span>
            </div>

            {/* Admin Platform KPI Cards */}
            <div className="insights-overview-grid" style={{ marginBottom: 'var(--space-6)' }}>
              <div className="metric-tile">
                <div className="metric-tile-title">Total Registered Users</div>
                <div className="metric-tile-number" style={{ color: 'var(--accent-indigo)' }}>
                  {platformStats ? platformStats.totalUsers.toLocaleString() : '—'}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--accent-sage)', fontWeight: 600 }}>Active platform members</div>
              </div>

              <div className="metric-tile">
                <div className="metric-tile-title">Total Published Pushes</div>
                <div className="metric-tile-number">
                  {platformStats ? platformStats.totalPublishedPosts.toLocaleString() : '—'}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--accent-sage)', fontWeight: 600 }}>Across 4 spaces</div>
              </div>

              <div className="metric-tile">
                <div className="metric-tile-title">Community Claps &amp; Confessions</div>
                <div className="metric-tile-number" style={{ color: 'var(--brand-terracotta)' }}>
                  {platformStats
                    ? platformStats.totalClaps >= 1000
                      ? `${(platformStats.totalClaps / 1000).toFixed(1)}K`
                      : platformStats.totalClaps.toLocaleString()
                    : '—'}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {platformStats ? `${platformStats.totalConfessions} anonymous confessions` : '—'}
                </div>
              </div>

              <div className="metric-tile">
                <div className="metric-tile-title">Moderation Queue</div>
                <div className="metric-tile-number" style={{ color: 'var(--accent-rose)' }}>{flaggedQueue.length}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>requires review</div>
              </div>
            </div>

            {/* Moderation Queue Card */}
            {flaggedQueue.length > 0 ? (
              <div className="card" style={{ padding: 'var(--space-6)', marginBottom: 'var(--space-6)', borderLeft: '4px solid var(--accent-rose)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-4)' }}>
                  <h2 className="title-section" style={{ fontSize: '1.15rem', margin: 0, color: 'var(--text-main)' }}>
                    Content Moderation &amp; Review Queue
                  </h2>
                  <span className="badge badge-confession">{flaggedQueue.length} items flagged</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                  {flaggedQueue.map(item => (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: 'var(--space-3) var(--space-4)',
                        backgroundColor: 'var(--bg-subtle)',
                        borderRadius: 'var(--radius-md)',
                        flexWrap: 'wrap',
                        gap: 'var(--space-3)'
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span className="badge badge-dev">{item.type}</span>
                          <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-main)' }}>{item.title}</span>
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                          Reason: <em>{item.reason}</em> • Flagged by {item.reportedBy}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                        <button
                          onClick={() => handleResolveReport(item.id, 'dismiss')}
                          className="btn btn-secondary btn-sm"
                          style={{ borderRadius: 'var(--radius-full)' }}
                        >
                          Approve / Clear
                        </button>
                        <button
                          onClick={() => handleResolveReport(item.id, 'redact')}
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--accent-rose)' }}
                        >
                          Redact
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="card" style={{ padding: 'var(--space-5)', marginBottom: 'var(--space-6)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                  <span className="icon icon-sm" style={{ color: 'var(--accent-sage)' }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                      <polyline points="22 4 12 14.01 9 11.01" />
                    </svg>
                  </span>
                  <span>Moderation Queue is clear. No reports or flagged publications currently require review.</span>
                </div>
              </div>
            )}

            {/* User Directory & Role Promotion Table */}
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              {actionError && (
                <div
                  role="alert"
                  style={{
                    marginBottom: 'var(--space-4)',
                    padding: 'var(--space-3) var(--space-4)',
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: 'rgba(225, 29, 72, 0.1)',
                    border: '1px solid rgba(225, 29, 72, 0.25)',
                    color: 'var(--accent-rose)',
                    fontSize: '0.85rem',
                    fontWeight: 500
                  }}
                >
                  {actionError}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-4)' }}>
                <div>
                  <h2 className="title-section" style={{ fontSize: '1.15rem', margin: 0 }}>User Directory &amp; Role Assignments</h2>
                  <p className="text-secondary" style={{ fontSize: '0.825rem', margin: 0 }}>
                    Promote contributors to Administrator or suspend accounts violating the Safe Harbor pledge.
                  </p>
                </div>
                <span className="badge badge-neutral">{usersList.length} registered accounts</span>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.885rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--border-subtle)', textAlign: 'left', color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                      <th style={{ padding: '0.75rem 0.5rem' }}>USER</th>
                      <th style={{ padding: '0.75rem 0.5rem' }}>EMAIL</th>
                      <th style={{ padding: '0.75rem 0.5rem' }}>SPECIFIED ROLE</th>
                      <th style={{ padding: '0.75rem 0.5rem' }}>PUSHES</th>
                      <th style={{ padding: '0.75rem 0.5rem' }}>STATUS</th>
                      <th style={{ padding: '0.75rem 0.5rem', textAlign: 'right' }}>MANAGE ROLE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usersList.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ padding: 'var(--space-6)', textAlign: 'center', color: 'var(--text-muted)' }}>
                          No registered accounts returned or administrator authentication required.
                        </td>
                      </tr>
                    ) : (
                      usersList.map(u => (
                        <tr key={u.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ padding: '0.85rem 0.5rem' }}>
                            <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>{u.name || 'Anonymous User'}</div>
                            <div style={{ fontSize: '0.775rem', color: 'var(--text-muted)' }}>@{u.username || 'user'}</div>
                          </td>
                          <td style={{ padding: '0.85rem 0.5rem', color: 'var(--text-secondary)' }}>{u.email}</td>
                          <td style={{ padding: '0.85rem 0.5rem' }}>
                            {u.role === 'admin' ? (
                              <span className="badge badge-tutorial" style={{ backgroundColor: 'rgba(99, 102, 241, 0.12)', color: 'var(--accent-indigo)' }}>
                                admin
                              </span>
                            ) : (
                              <span className="badge badge-neutral">user (author)</span>
                            )}
                          </td>
                          <td style={{ padding: '0.85rem 0.5rem' }}>{u.postsCount ?? u._count?.posts ?? 0}</td>
                          <td style={{ padding: '0.85rem 0.5rem' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                fontSize: '0.8rem',
                                color: (u.status || 'Active') === 'Active' ? 'var(--status-emerald)' : 'var(--accent-rose)',
                                fontWeight: 600
                              }}
                            >
                              ● {u.status || 'Active'}
                            </span>
                          </td>
                          <td style={{ padding: '0.85rem 0.5rem', textAlign: 'right' }}>
                            <button
                              onClick={() => toggleUserRole(u.id)}
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '0.25rem 0.65rem', fontSize: '0.775rem', borderRadius: 'var(--radius-full)' }}
                            >
                              {u.role === 'admin' ? 'Demote to Author' : 'Promote to Admin'}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}

      </div>
    </main>
  );
}
