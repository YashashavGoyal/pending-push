import Link from 'next/link';
import { fetchFeed } from '@/lib/api';
import HomeFeedTabs from '@/Components/HomeFeedTabs';
import NewsletterWidget from '@/Components/NewsletterWidget';

export const dynamic = 'force-dynamic';

function getSpaceRoute(category: string): string {
  if (category === 'dev-log') return '/dev-logs';
  if (category === 'tutorial') return '/tutorials';
  if (category === 'confession') return '/confessions';
  return '/articles';
}

export default async function HomePage() {
  const { featured, stories } = await fetchFeed();
  const trendingStories = stories.slice(0, 4);
  const featuredHref = featured
    ? featured.category === 'confession'
      ? '/confessions'
      : `${getSpaceRoute(featured.category)}/${featured.slug}`
    : '/articles';

  return (
    <main className="page-wrapper">
      <div className="container">
        
        {/* 2-COLUMN EDITORIAL BLOG GRID (Main Feed + Sidebar) */}
        <div className="blog-layout">

          {/* LEFT COLUMN: FEATURED STORY & STORIES STREAM */}
          <div>

            {!featured && stories.length === 0 ? (
              <div className="card" style={{ padding: 'var(--space-8)', textAlign: 'center', marginBottom: 'var(--space-6)' }}>
                <div style={{ fontSize: '2.5rem', marginBottom: 'var(--space-2)' }}>📝</div>
                <h2 style={{ fontSize: '1.35rem', fontWeight: 800, marginBottom: 'var(--space-2)' }}>No Stories Published Yet</h2>
                <p className="text-secondary" style={{ maxWidth: '460px', margin: '0 auto var(--space-4)', fontSize: '0.925rem' }}>
                  The platform feed is waiting for its first push. Be the first developer to publish an essay, technical dev log, or interactive masterclass.
                </p>
                <Link href="/studio" className="btn btn-primary btn-sm" style={{ borderRadius: 'var(--radius-full)' }}>
                  Open Author Studio &rarr;
                </Link>
              </div>
            ) : (
              <>
                {/* 1. FEATURED STORY OF THE WEEK */}
                {featured && (
                  <article className="featured-story-card">
                    <div className="featured-kicker">
                      <span>✦ Featured Publication</span>
                      <span>•</span>
                      <span>{featured.category}</span>
                    </div>
                    
                    <h1 className="featured-title">
                      <Link href={featuredHref}>
                        {featured.title}
                      </Link>
                    </h1>

                    <p className="featured-summary">
                      {featured.summary}
                    </p>

                    <div className="story-meta-row">
                      <Link href={`/profile/${featured.author.username}`} className="story-author-chip">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img className="story-author-avatar" src={featured.author.avatar} alt={featured.author.name} />
                        <span>{featured.author.name} (@{featured.author.username})</span>
                      </Link>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)' }}>
                        <span>{featured.readTime}</span>
                        <span>•</span>
                        <span style={{ color: 'var(--brand-terracotta)', fontWeight: 600 }}>{featured.relates} relates</span>
                        <span>•</span>
                        <span className="icon icon-sm" style={{ color: 'var(--text-muted)', cursor: 'pointer' }} title="Bookmark Story">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
                          </svg>
                        </span>
                      </div>
                    </div>
                  </article>
                )}

                {/* 2. FEED TABS & STORIES STREAM */}
                {stories.length > 0 && <HomeFeedTabs initialStories={stories} />}
              </>
            )}

          </div>

          {/* RIGHT COLUMN: PUBLICATION SIDEBAR */}
          <aside className="blog-sidebar">
            
            {/* 1. TRENDING PUSHES */}
            <div className="sidebar-widget">
              <div className="sidebar-title">
                <span>Trending Pushes</span>
                <span className="badge badge-neutral" style={{ fontSize: '0.65rem' }}>Live Feed</span>
              </div>
              <div className="trending-list">
                {trendingStories.length === 0 ? (
                  <p className="text-muted" style={{ fontSize: '0.825rem', margin: 0 }}>
                    Published stories will appear here as contributors push new posts.
                  </p>
                ) : (
                  trendingStories.map((item, index) => {
                    const itemHref = item.category === 'confession' ? '/confessions' : `${getSpaceRoute(item.category)}/${item.slug}`;
                    return (
                      <div key={item.id} className="trending-item">
                        <span className="trending-number">0{index + 1}</span>
                        <div className="trending-content">
                          <Link href={itemHref} className="trending-headline">
                            {item.title}
                          </Link>
                          <span className="trending-byline">
                            {item.author.name} • {item.readTime}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* 2. CURATED TOPICS */}
            <div className="sidebar-widget">
              <div className="sidebar-title">
                <span>Curated Topics</span>
              </div>
              <div className="topic-cloud">
                <Link href="/dev-logs" className="topic-chip">#Architecture</Link>
                <Link href="/dev-logs" className="topic-chip">#Fastify5</Link>
                <Link href="/dev-logs" className="topic-chip">#Rust</Link>
                <Link href="/dev-logs" className="topic-chip">#Nextjs15</Link>
                <Link href="/articles" className="topic-chip">#Leadership</Link>
                <Link href="/confessions" className="topic-chip">#PostMortem</Link>
                <Link href="/tutorials" className="topic-chip">#RedisStreams</Link>
                <Link href="/articles" className="topic-chip">#CleanCode</Link>
              </div>
            </div>

            {/* 3. SPOTLIGHT MASTERCLASS */}
            <div className="sidebar-widget" style={{ borderLeft: '4px solid var(--accent-sage)' }}>
              <div className="sidebar-title" style={{ color: 'var(--accent-sage)' }}>
                <span>Interactive Learning</span>
              </div>
              <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.4rem', lineHeight: 1.35 }}>
                <Link href="/tutorials">
                  Interactive Engineering Tracks &amp; Guided Walk-Throughs
                </Link>
              </h4>
              <p style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: 'var(--space-4)' }}>
                Step-by-step architecture syllabi with progress tracking and production code walkthroughs.
              </p>
              <Link href="/tutorials" className="btn btn-secondary btn-sm" style={{ width: '100%', borderRadius: 'var(--radius-full)' }}>
                <span>Explore Tutorials Space →</span>
              </Link>
            </div>

            {/* 4. DISPATCH NEWSLETTER */}
            <div className="sidebar-widget">
              <div className="sidebar-title">
                <span>The Engineering Dispatch</span>
              </div>
              <p style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', lineHeight: 1.55, marginBottom: 'var(--space-4)' }}>
                Stay updated with weekly architecture retrospectives, engineering benchmarks, and community post-mortems.
              </p>
              <NewsletterWidget />
            </div>

          </aside>

        </div>

      </div>
    </main>
  );
}
