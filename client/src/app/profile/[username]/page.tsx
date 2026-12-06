import Link from 'next/link';
import { notFound } from 'next/navigation';
import FollowButton from '@/Components/FollowButton';
import ActivityHeatmap from '@/Components/ActivityHeatmap';
import { fetchFeed, fetchUserActivity, fetchUserProfile } from '@/lib/api';

export const dynamic = 'force-dynamic';

interface ProfileProps {
  params: Promise<{ username: string }>;
}

function getSpaceRoute(category: string): string {
  if (category === 'dev-log') return '/dev-logs';
  if (category === 'tutorial') return '/tutorials';
  return '/articles';
}

export async function generateMetadata({ params }: ProfileProps) {
  const { username } = await params;
  const profile = await fetchUserProfile(username);
  if (!profile) {
    return {
      title: 'Developer Profile Not Found — Pending Push',
    };
  }
  return {
    title: `${profile.name || profile.username} — Pending Push Developer Profile`,
    description: profile.bio || `Public developer profile and readership insights for @${profile.username}.`
  };
}

export default async function ProfilePage({ params }: ProfileProps) {
  const { username } = await params;
  const [profile, activity] = await Promise.all([
    fetchUserProfile(username),
    fetchUserActivity(username),
  ]);

  if (!profile) {
    notFound();
  }

  const displayName = profile.name || profile.username;
  const displayAvatar = profile.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80';
  const displayBio = profile.bio || 'Software engineer and technical contributor on Pending Push.';
  const displayRole = profile.role === 'admin' ? 'Security Admin' : 'Contributor';
  const targetId = profile.id || profile.username;

  if (profile.isPrivate && !profile.isOwner) {
    return (
      <main className="page-wrapper">
        <div className="container">
          <section className="card" style={{ padding: 'var(--space-8)', textAlign: 'center', maxWidth: '640px', margin: '0 auto' }}>
            <img
              style={{ width: '5rem', height: '5rem', borderRadius: '999px', objectFit: 'cover', border: '3px solid var(--border-subtle)', marginBottom: 'var(--space-4)' }}
              src={displayAvatar}
              alt={displayName}
            />
            <h1 style={{ fontSize: '1.65rem', fontWeight: 800, fontFamily: 'var(--font-display)', marginBottom: '0.25rem' }}>
              {displayName}
            </h1>
            <div className="text-muted" style={{ fontFamily: 'var(--font-mono)', fontSize: '0.875rem', marginBottom: 'var(--space-4)' }}>
              @{profile.username}
            </div>
            <div className="badge badge-neutral" style={{ marginBottom: 'var(--space-4)' }}>
              Private Developer Profile
            </div>
            <p className="text-secondary" style={{ fontSize: '0.925rem', lineHeight: 1.6, marginBottom: 'var(--space-5)' }}>
              This contributor has set their profile activity, reading history, and engagement telemetry to private.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <FollowButton authorId={targetId} initialFollowers={profile.followersCount ?? 0} />
            </div>
          </section>
        </div>
      </main>
    );
  }

  const authorFeed = await fetchFeed(undefined, { authorId: profile.id, limit: 50 });
  const authoredPosts = [authorFeed.featured, ...authorFeed.stories].filter(
    (p): p is NonNullable<typeof p> => Boolean(p)
  );
  const joinedLabel = profile.createdAt
    ? new Date(profile.createdAt).toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : null;

  return (
    <main className="page-wrapper">
      <div className="container">

        {/* Friendly Profile Bio Card */}
        <section className="card" style={{ marginBottom: 'var(--space-8)', padding: 'var(--space-8)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-6)' }}>
            
            <div style={{ display: 'flex', gap: 'var(--space-6)', alignItems: 'center', flexWrap: 'wrap' }}>
              <img
                style={{ width: '5.5rem', height: '5.5rem', borderRadius: '999px', objectFit: 'cover', border: '3px solid var(--brand-terracotta)' }}
                src={displayAvatar}
                alt={displayName}
              />
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <h1 style={{ fontSize: '1.85rem', fontWeight: 800, fontFamily: 'var(--font-display)', margin: 0 }}>{displayName}</h1>
                  <span className="badge badge-dev">{displayRole}</span>
                </div>
                <div style={{ fontSize: '0.885rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: '0.2rem' }}>
                  @{profile.username}{joinedLabel ? ` • Member since ${joinedLabel}` : ''}
                </div>
                
                <p style={{ color: 'var(--text-secondary)', maxWidth: '620px', fontSize: '0.95rem', marginTop: '0.6rem', lineHeight: 1.6 }}>
                  {displayBio}
                </p>

                <div style={{ display: 'flex', gap: 'var(--space-5)', marginTop: 'var(--space-4)', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  <span><strong style={{ color: 'var(--text-main)' }}>{profile.followersCount ?? 0}</strong> Followers</span>
                  <span><strong style={{ color: 'var(--text-main)' }}>{profile.followingCount ?? 0}</strong> Following</span>
                  <span><strong style={{ color: 'var(--text-main)' }}>{profile.storiesCount ?? authoredPosts.length}</strong> Pushes</span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
              <FollowButton authorId={targetId} initialFollowers={profile.followersCount ?? 0} />
              <Link href="/settings" className="btn btn-secondary btn-sm" style={{ borderRadius: 'var(--radius-full)' }}>Settings</Link>
            </div>

          </div>
        </section>

        {/* PUBLIC INSIGHTS SECTION */}
        <section className="heatmap-container" style={{ marginBottom: 'var(--space-8)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-6)', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="badge badge-tutorial">Public Insights Active</span>
                <span className="text-muted" style={{ fontSize: '0.85rem' }}>Live profile telemetry</span>
              </div>
              <h2 className="title-section" style={{ marginTop: '0.35rem', marginBottom: 0 }}>Community Impact &amp; Activity</h2>
            </div>
            <span className="text-muted" style={{ fontSize: '0.85rem', fontFamily: 'var(--font-mono)' }}>trailing 52 weeks</span>
          </div>

          {/* Metric KPI Tiles */}
          <div className="insights-overview-grid" style={{ marginBottom: 'var(--space-6)' }}>
            <div className="metric-tile">
              <div className="metric-tile-title">Published Pushes</div>
              <div className="metric-tile-number" style={{ color: 'var(--brand-terracotta)' }}>
                {(profile.storiesCount ?? authoredPosts.length).toLocaleString()}
              </div>
              <div className="text-muted" style={{ fontSize: '0.8rem' }}>Articles, dev logs &amp; tracks</div>
            </div>

            <div className="metric-tile">
              <div className="metric-tile-title">52-Week Contributions</div>
              <div className="metric-tile-number" style={{ color: 'var(--accent-rose)' }}>
                {activity.totalContributions.toLocaleString()}
              </div>
              <div className="text-muted" style={{ fontSize: '0.8rem' }}>Public pushes &amp; replies</div>
            </div>

            <div className="metric-tile">
              <div className="metric-tile-title">Current Streak</div>
              <div className="metric-tile-number" style={{ color: 'var(--accent-sage)' }}>
                {activity.currentStreak}d
              </div>
              <div className="text-muted" style={{ fontSize: '0.8rem' }}>Longest streak: {activity.longestStreak}d</div>
            </div>

            <div className="metric-tile">
              <div className="metric-tile-title">Followers</div>
              <div className="metric-tile-number" style={{ color: 'var(--brand-terracotta)' }}>
                {(profile.followersCount ?? 0).toLocaleString()}
              </div>
              <div className="text-muted" style={{ fontSize: '0.8rem' }}>Following {(profile.followingCount ?? 0).toLocaleString()} developers</div>
            </div>
          </div>

          {/* 52-Week Dynamic Activity Heatmap */}
          <ActivityHeatmap activity={activity} username={profile.username} />
        </section>

        {/* Published Work Stream */}
        <section>
          <div style={{ display: 'flex', gap: 'var(--space-4)', marginBottom: 'var(--space-5)', borderBottom: '1px solid var(--border-subtle)', paddingBottom: 'var(--space-2)' }}>
            <span style={{ fontWeight: 700, color: 'var(--brand-terracotta)', fontSize: '1rem', borderBottom: '2px solid var(--brand-terracotta)', paddingBottom: '0.5rem' }}>
              Published Pushes ({authoredPosts.length})
            </span>
          </div>

          {authoredPosts.length === 0 ? (
            <div className="card" style={{ padding: 'var(--space-8)', textAlign: 'center', color: 'var(--text-muted)' }}>
              No public articles or dev logs published by @{profile.username} yet.
            </div>
          ) : (
            <div className="feed-stream">
              {authoredPosts.map(post => {
                const spaceRoute = getSpaceRoute(post.category);
                return (
                  <article key={post.id} className="story-card">
                    <div>
                      <div className="story-kicker" style={{ color: 'var(--brand-terracotta)' }}>
                        {post.category} • {post.tags.join(', ') || 'engineering'}
                      </div>
                      <h3 className="story-title">
                        <Link href={`${spaceRoute}/${post.slug}`}>
                          {post.title}
                        </Link>
                      </h3>
                      <p className="story-excerpt">{post.summary}</p>
                      <div className="story-meta-row">
                        <span>{post.publishedAt}</span>
                        <span>•</span>
                        <span>{post.readTime}</span>
                        <span>•</span>
                        <span style={{ color: 'var(--brand-terracotta)', fontWeight: 600 }}>{post.relates} relates</span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

      </div>
    </main>
  );
}
