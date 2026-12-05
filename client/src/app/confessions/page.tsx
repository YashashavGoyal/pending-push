'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { Confession } from '@/lib/types';
import { fetchConfessions, clapPost, fetchInteractionStatus } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import MarkdownRenderer from '@/Components/MarkdownRenderer';
import StoryComments from '@/Components/StoryComments';
import ReportButton from '@/Components/ReportButton';
import { useToast } from '@/Components/ToastProvider';
import { buildAuthHref, getCurrentRelativeUrl } from '@/lib/redirect-utils';

type ConfessionFilter = 'all' | 'incidents' | 'imposter' | 'career' | 'latenight';

export default function ConfessionsPage() {
  const { user, token, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const [confessions, setConfessions] = useState<Confession[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<ConfessionFilter>('all');
  const [relatedState, setRelatedState] = useState<{
    ownerKey: string;
    ids: Record<string, boolean>;
  }>({ ownerKey: '', ids: {} });
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});

  const ownerKey = user?.id || 'guest';
  const relatedIds = relatedState.ownerKey === ownerKey ? relatedState.ids : {};

  useEffect(() => {
    let active = true;
    fetchConfessions().then(data => {
      if (!active) return;
      setConfessions(data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const inFlightRelatesRef = useRef<Set<string>>(new Set());
  const confessionIds = useMemo(() => confessions.map(c => c.id), [confessions]);
  const confessionIdsKey = useMemo(() => confessionIds.join(','), [confessionIds]);

  useEffect(() => {
    if (!isAuthenticated || !token || !confessionIdsKey) return;
    const idsToCheck = confessionIdsKey.split(',').filter(Boolean);
    if (idsToCheck.length === 0) return;

    let active = true;
    fetchInteractionStatus(idsToCheck, undefined, token).then(status => {
      if (!active || !status) return;
      setRelatedState(prev => {
        const currentIds = prev.ownerKey === ownerKey ? prev.ids : {};
        const merged: Record<string, boolean> = {};
        for (const id of idsToCheck) {
          if (inFlightRelatesRef.current.has(id)) {
            if (currentIds[id]) merged[id] = true;
          } else if ((status.clapsByPostId[id] || 0) >= 1) {
            merged[id] = true;
          }
        }
        return { ownerKey, ids: merged };
      });
    });
    return () => {
      active = false;
    };
  }, [isAuthenticated, token, confessionIdsKey, ownerKey]);

  const handleRelate = async (id: string) => {
    if (!isAuthenticated) {
      toast.warning('Sign in to send empathy relates and keep your reaction saved.', {
        title: 'Sign in required',
        action: {
          label: 'Sign in →',
          href: buildAuthHref('/login', getCurrentRelativeUrl(`#confession-${id}`)),
        },
      });
      return;
    }
    if (inFlightRelatesRef.current.has(id)) {
      return;
    }
    inFlightRelatesRef.current.add(id);

    const wasRelated = Boolean(relatedIds[id]);
    const nextRelated = !wasRelated;

    setConfessions(prev =>
      prev.map(c =>
        c.id === id
          ? { ...c, relates: nextRelated ? c.relates + 1 : Math.max(0, c.relates - 1) }
          : c
      )
    );
    setRelatedState(prev => {
      const nextIds = { ...(prev.ownerKey === ownerKey ? prev.ids : {}) };
      if (nextRelated) {
        nextIds[id] = true;
      } else {
        delete nextIds[id];
      }
      return { ownerKey, ids: nextIds };
    });

    try {
      const res = await clapPost(id, 1, token);
      if (!res.success) {
        setConfessions(prev =>
          prev.map(c =>
            c.id === id
              ? { ...c, relates: wasRelated ? c.relates + 1 : Math.max(0, c.relates - 1) }
              : c
          )
        );
        setRelatedState(prev => {
          const nextIds = { ...(prev.ownerKey === ownerKey ? prev.ids : {}) };
          if (wasRelated) {
            nextIds[id] = true;
          } else {
            delete nextIds[id];
          }
          return { ownerKey, ids: nextIds };
        });
        toast.error(res.message || 'Unable to record your reaction. Please try again.');
      } else {
        const serverRelated = typeof res.userClaps === 'number' ? res.userClaps >= 1 : nextRelated;
        setRelatedState(prev => {
          const nextIds = { ...(prev.ownerKey === ownerKey ? prev.ids : {}) };
          if (serverRelated) {
            nextIds[id] = true;
          } else {
            delete nextIds[id];
          }
          return { ownerKey, ids: nextIds };
        });
        if (typeof res.totalClaps === 'number') {
          setConfessions(prev =>
            prev.map(c => (c.id === id ? { ...c, relates: res.totalClaps! } : c))
          );
        }
      }
    } finally {
      inFlightRelatesRef.current.delete(id);
    }
  };

  const filteredConfessions = confessions.filter(c => {
    if (activeFilter === 'all') return true;
    return c.category === activeFilter;
  });

  const topResonant = [...confessions].sort((a, b) => b.relates - a.relates).slice(0, 2);

  return (
    <main className="page-wrapper">
      <div className="container">

        {/* Friendly Space Header */}
        <section className="space-header" style={{ marginBottom: 'var(--space-6)' }}>
          <div className="space-title-group">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
              <span className="badge badge-confession">04 / The Uncommitted Corner</span>
              <span className="text-muted" style={{ fontSize: '0.8rem' }}>100% Anonymous &amp; Empathetic</span>
            </div>
            <h1>Confessions</h1>
            <p>
              A warm, judgment-free space to share production incidents, imposter syndrome, silent refactors, and honest engineering moments.
            </p>
          </div>

          <div className="space-actions">
            <Link
              href="/studio?space=confessions"
              className="btn btn-primary btn-sm"
              style={{
                borderRadius: 'var(--radius-full)',
                backgroundColor: 'var(--accent-rose)',
                borderColor: 'var(--accent-rose)'
              }}
            >
              <span className="icon icon-sm">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
              </span>
              <span>Write Confession</span>
            </Link>
          </div>
        </section>

        {/* 2-COLUMN COMMUNITY LAYOUT */}
        <div className="blog-layout">

          {/* LEFT COLUMN: CONFESSIONS FEED */}
          <div>

            {/* Studio Compose Banner */}
            <div
              style={{
                backgroundColor: 'rgba(249, 115, 22, 0.03)',
                border: '1px dashed var(--brand-terracotta)',
                borderRadius: 'var(--radius-xl)',
                padding: 'var(--space-6)',
                marginBottom: 'var(--space-6)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 'var(--space-4)',
                flexWrap: 'wrap'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                <div
                  style={{
                    width: '2.5rem',
                    height: '2.5rem',
                    borderRadius: 'var(--radius-full)',
                    backgroundColor: 'var(--brand-terracotta-subtle)',
                    color: 'var(--brand-terracotta)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700
                  }}
                >
                  <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                  </svg>
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main)' }}>
                    Have an untold incident or quiet regret?
                  </div>
                  <div style={{ fontSize: '0.825rem', color: 'var(--text-muted)' }}>
                    No usernames attached. Write in full Markdown inside Author Studio.
                  </div>
                </div>
              </div>
              <Link
                href="/studio?space=confessions"
                className="btn btn-secondary btn-sm"
                style={{ borderRadius: 'var(--radius-full)', flexShrink: 0 }}
              >
                Share Anonymously &rarr;
              </Link>
            </div>

            {/* Filter Pills */}
            <div
              style={{
                display: 'flex',
                gap: 'var(--space-2)',
                marginBottom: 'var(--space-6)',
                flexWrap: 'wrap',
                alignItems: 'center'
              }}
            >
              {[
                { key: 'all', label: `All Confessions (${confessions.length})` },
                { key: 'incidents', label: 'Incidents & Production' },
                { key: 'imposter', label: 'Imposter Syndrome' },
                { key: 'career', label: 'Career & Team' },
                { key: 'latenight', label: 'Late Night Regrets' },
              ].map(tab => (
                <button
                  key={tab.key}
                  onClick={() => setActiveFilter(tab.key as ConfessionFilter)}
                  className="topic-chip"
                  style={{
                    backgroundColor: activeFilter === tab.key ? 'var(--accent-rose)' : undefined,
                    color: activeFilter === tab.key ? '#ffffff' : undefined,
                    borderColor: activeFilter === tab.key ? 'var(--accent-rose)' : undefined,
                    fontWeight: activeFilter === tab.key ? 700 : undefined
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Confessions Stream */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              {loading ? (
                <div style={{ padding: 'var(--space-8)', textAlign: 'center', color: 'var(--text-muted)' }}>
                  Loading uncommitted confessions...
                </div>
              ) : filteredConfessions.length === 0 ? (
                <div className="card" style={{ padding: 'var(--space-8)', textAlign: 'center', borderRadius: 'var(--radius-xl)' }}>
                  <div style={{ fontSize: '2rem', marginBottom: 'var(--space-2)' }}>🦊</div>
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 700, marginBottom: 'var(--space-2)' }}>No Confessions Found</h3>
                  <p className="text-secondary" style={{ maxWidth: '420px', margin: '0 auto var(--space-4)', fontSize: '0.9rem' }}>
                    There are no uncommitted confessions in this filter yet. Be the first to anonymously share your story.
                  </p>
                  <Link
                    href="/studio?space=confessions"
                    className="btn btn-secondary btn-sm"
                    style={{ borderRadius: 'var(--radius-full)' }}
                  >
                    Share First Confession &rarr;
                  </Link>
                </div>
              ) : (
                filteredConfessions.map(confession => {
                  const isRel = Boolean(relatedIds[confession.id]);
                  const showTitle =
                    confession.title &&
                    !confession.message.trimStart().startsWith('#');
                  return (
                    <article
                      key={confession.id}
                      id={`confession-${confession.id}`}
                      className="card"
                      style={{
                        borderRadius: 'var(--radius-xl)',
                        padding: 'var(--space-6)',
                        border: '1px solid var(--border-card)',
                        transition: 'all var(--transition-normal)',
                        scrollMarginTop: '90px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-3)', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <div
                            style={{
                              width: '2rem',
                              height: '2rem',
                              borderRadius: 'var(--radius-full)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              backgroundColor: 'var(--accent-rose-subtle)',
                              color: 'var(--accent-rose)',
                              fontSize: '0.8rem',
                              fontWeight: 700
                            }}
                          >
                            🦊
                          </div>
                          <span style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-main)' }}>
                            {confession.alias}
                          </span>
                          <span className="text-muted" style={{ fontSize: '0.8rem' }}>• {confession.timeAgo}</span>
                        </div>
                        <span className="badge badge-confession">{confession.categoryLabel}</span>
                      </div>

                      {showTitle && (
                        <h2 style={{ fontSize: '1.15rem', fontWeight: 700, margin: '0 0 var(--space-3)', color: 'var(--text-main)' }}>
                          {confession.title}
                        </h2>
                      )}

                      <div className="prose" style={{ fontSize: '0.95rem', marginBottom: 'var(--space-4)' }}>
                        <MarkdownRenderer content={confession.message} />
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle)', paddingTop: 'var(--space-3)', fontSize: '0.825rem' }}>
                        <button
                          type="button"
                          onClick={() => handleRelate(confession.id)}
                          aria-pressed={isRel}
                          title={isRel ? 'Click to remove your relate' : 'Relate to this confession'}
                          className="btn btn-secondary btn-sm"
                          style={{
                            borderRadius: 'var(--radius-full)',
                            color: isRel ? 'var(--accent-rose)' : undefined,
                            borderColor: isRel ? 'var(--accent-rose)' : undefined,
                            cursor: 'pointer',
                            opacity: 1
                          }}
                        >
                          <span className="icon icon-sm">
                            <svg viewBox="0 0 24 24" fill={isRel ? 'currentColor' : 'none'} stroke="currentColor">
                              <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                            </svg>
                          </span>
                          <span>{isRel ? 'Related' : 'I Relate'} ({confession.relates})</span>
                        </button>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedComments(prev => ({
                                ...prev,
                                [confession.id]: !prev[confession.id],
                              }))
                            }
                            aria-expanded={Boolean(expandedComments[confession.id])}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              color: expandedComments[confession.id] ? 'var(--accent-rose)' : 'var(--text-muted)',
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              font: 'inherit',
                              padding: '0.2rem 0.4rem'
                            }}
                          >
                            <span className="icon icon-sm">
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                              </svg>
                            </span>
                            <span>{confession.commentsCount} replies</span>
                          </button>

                          <ReportButton postId={confession.id} />
                        </div>
                      </div>

                      {expandedComments[confession.id] && (
                        <StoryComments
                          postId={confession.id}
                          variant="embedded"
                          returnAnchor={`#confession-${confession.id}`}
                        />
                      )}
                    </article>
                  );
                })
              )}
            </div>

          </div>

          {/* RIGHT COLUMN: SIDEBAR */}
          <aside className="blog-sidebar">
            
            {/* Safe Harbor Community Pledge */}
            <div className="sidebar-widget" style={{ borderLeft: '4px solid var(--accent-rose)' }}>
              <div className="sidebar-title">
                <span>Safe Harbor Pledge</span>
              </div>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 'var(--space-3)' }}>
                This space operates on radical developer empathy. Every senior engineer has broken production, dropped tables, or felt out of place.
              </p>
              <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', fontSize: '0.825rem', color: 'var(--text-secondary)' }}>
                <li>✓ 100% Anonymous &amp; Unindexed</li>
                <li>✓ No finger-pointing or harassment</li>
                <li>✓ Real stories, real recovery lessons</li>
              </ul>
            </div>

            {/* Trending Confessions */}
            <div className="sidebar-widget">
              <div className="sidebar-title">
                <span>Most Resonant Stories</span>
              </div>
              <div className="trending-list">
                {topResonant.length === 0 ? (
                  <p className="text-muted" style={{ fontSize: '0.825rem', margin: 0 }}>
                    Resonant confessions will appear here once shared.
                  </p>
                ) : (
                  topResonant.map((item, idx) => {
                    const headlineSource = item.title || item.message.replace(/[#*`>]/g, '').trim();
                    return (
                      <div key={item.id} className="trending-item">
                        <span className="trending-number" style={{ color: 'var(--accent-rose)' }}>0{idx + 1}</span>
                        <div className="trending-content">
                          <span className="trending-headline">
                            {headlineSource.length > 68 ? `${headlineSource.slice(0, 68)}...` : headlineSource}
                          </span>
                          <span className="trending-byline">{item.relates} relates • {item.commentsCount} replies</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

          </aside>

        </div>

      </div>
    </main>
  );
}
