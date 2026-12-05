'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { Post } from '@/lib/types';

interface FilteredSpaceStreamProps {
  posts: Post[];
  basePath: '/articles' | '/dev-logs';
  allLabel: string;
  accentColor?: string;
}

export default function FilteredSpaceStream({
  posts,
  basePath,
  allLabel,
  accentColor = 'var(--brand-terracotta)',
}: FilteredSpaceStreamProps) {
  const [selectedTag, setSelectedTag] = useState<string>('all');

  const topTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const post of posts) {
      for (const tag of post.tags || []) {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 6)
      .map(([tag]) => tag);
  }, [posts]);

  const visiblePosts = useMemo(() => {
    if (selectedTag === 'all') return posts;
    return posts.filter((p) => (p.tags || []).includes(selectedTag));
  }, [posts, selectedTag]);

  return (
    <div>
      <div
        style={{
          display: 'flex',
          gap: 'var(--space-2)',
          marginBottom: 'var(--space-6)',
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <button
          type="button"
          onClick={() => setSelectedTag('all')}
          className="topic-chip"
          style={{
            backgroundColor: selectedTag === 'all' ? 'var(--brand-terracotta-subtle)' : undefined,
            color: selectedTag === 'all' ? 'var(--brand-terracotta)' : undefined,
            borderColor: selectedTag === 'all' ? 'var(--brand-terracotta)' : undefined,
            fontWeight: selectedTag === 'all' ? 700 : undefined,
            cursor: 'pointer',
          }}
        >
          {allLabel} ({posts.length})
        </button>

        {topTags.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => setSelectedTag(tag)}
            className="topic-chip"
            style={{
              backgroundColor: selectedTag === tag ? 'var(--brand-terracotta-subtle)' : undefined,
              color: selectedTag === tag ? 'var(--brand-terracotta)' : undefined,
              borderColor: selectedTag === tag ? 'var(--brand-terracotta)' : undefined,
              fontWeight: selectedTag === tag ? 700 : undefined,
              cursor: 'pointer',
            }}
          >
            {tag}
          </button>
        ))}
      </div>

      {visiblePosts.length === 0 ? (
        <div className="card" style={{ padding: 'var(--space-6)', textAlign: 'center', color: 'var(--text-muted)' }}>
          No more entries match tag &ldquo;{selectedTag}&rdquo;.
        </div>
      ) : (
        <div className="feed-stream">
          {visiblePosts.map((item) => (
            <article key={item.id} className="story-card">
              <div>
                <div className="story-kicker" style={{ color: accentColor }}>
                  {item.tags.length > 0 ? item.tags.join(' • ') : item.category}
                </div>
                <h3 className="story-title">
                  <Link href={`${basePath}/${item.slug}`}>{item.title}</Link>
                </h3>
                <p className="story-excerpt">{item.summary}</p>
                <div className="story-meta-row">
                  {item.category === 'confession' || item.author.username === 'Anonymous Developer' ? (
                    <span className="story-author-chip">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img className="story-author-avatar" src={item.author.avatar} alt={item.author.name} />
                      <span>{item.author.name}</span>
                    </span>
                  ) : (
                    <Link href={`/profile/${item.author.username}`} className="story-author-chip">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img className="story-author-avatar" src={item.author.avatar} alt={item.author.name} />
                      <span>{item.author.name}</span>
                    </Link>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                    <span>{item.readTime}</span>
                    <span>•</span>
                    <span>{item.relates} relates</span>
                  </div>
                </div>
              </div>
              {item.thumbnail && (
                <div className="story-thumbnail">
                  <span style={{ fontWeight: 700, color: 'var(--brand-terracotta)' }}>
                    {item.thumbnail.kicker}
                  </span>
                  <span style={{ fontSize: '0.7rem', margin: '4px 0' }}>{item.thumbnail.subtext}</span>
                  <span>{item.thumbnail.badge}</span>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
