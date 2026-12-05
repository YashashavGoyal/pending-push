'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { Post } from '@/lib/types';
import StoryInteractions from '@/Components/StoryInteractions';
import StoryComments from '@/Components/StoryComments';
import MarkdownRenderer from '@/Components/MarkdownRenderer';
import { useAuth } from '@/lib/auth-context';
import { useLocalStorageValue, setLocalStorageValue } from '@/lib/storage-store';

interface TutorialRunnerClientProps {
  post: Post;
}

export default function TutorialRunnerClient({ post }: TutorialRunnerClientProps) {
  const { user } = useAuth();
  const storageKey = `tutorial_progress_${user?.id || 'guest'}_${post.id}`;
  const rawSavedSteps = useLocalStorageValue(storageKey, '[]');

  const completedSteps = useMemo<number[]>(() => {
    try {
      const parsed = JSON.parse(rawSavedSteps || '[]');
      return Array.isArray(parsed) ? parsed.filter((n): n is number => typeof n === 'number') : [];
    } catch {
      return [];
    }
  }, [rawSavedSteps]);

  // Parse intro text + ## Heading sections without off-by-one mismatch
  const normalizedContent = (post.content || '').replace(/\r\n/g, '\n');
  const firstHeadingIdx = normalizedContent.search(/^##\s+/m);
  const introText = firstHeadingIdx > 0 ? normalizedContent.slice(0, firstHeadingIdx).trim() : '';
  const bodyAfterIntro = firstHeadingIdx >= 0 ? normalizedContent.slice(firstHeadingIdx) : normalizedContent;

  const rawSections = bodyAfterIntro
    ? bodyAfterIntro.split(/\n(?=##\s+)/).filter((s) => s.trim().length > 0)
    : ['## 1. Overview\n\nNo steps defined yet.'];

  const steps = rawSections.map((sec, idx) => {
    const lines = sec.split('\n');
    const isHeading = lines[0].startsWith('## ');
    const headingTitle = isHeading ? lines[0].replace(/^##\s+/, '').trim() : `Step ${idx + 1}`;
    const body = isHeading ? lines.slice(1).join('\n').trim() : sec.trim();
    return {
      num: idx + 1,
      title: headingTitle,
      body,
    };
  });

  const totalSteps = Math.max(1, steps.length);
  const progressPercent = Math.round((completedSteps.length / totalSteps) * 100);

  const toggleStep = (stepNum: number) => {
    const next = completedSteps.includes(stepNum)
      ? completedSteps.filter((s) => s !== stepNum)
      : [...completedSteps, stepNum];
    setLocalStorageValue(storageKey, JSON.stringify(next));
  };

  const scrollToStep = (stepNum: number) => {
    const el = document.getElementById(`step-${stepNum}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <main className="page-wrapper">
      <div className="container">

        {/* Breadcrumbs */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: 'var(--space-4)', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          <Link href="/tutorials">Tutorials Hub</Link>
          <span>/</span>
          <span style={{ color: 'var(--text-main)', fontWeight: 600, maxWidth: '400px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {post.title}
          </span>
        </div>

        <div className="tutorial-runner-layout">
          
          {/* Left Sidebar: Steps Checklist */}
          <aside className="tutorial-sidebar-nav">
            <div style={{ marginBottom: 'var(--space-4)', paddingBottom: 'var(--space-4)', borderBottom: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.775rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Your Progress
              </div>
              <div style={{ fontSize: '0.885rem', fontWeight: 700, color: 'var(--accent-sage)', margin: '0.35rem 0' }}>
                {completedSteps.length} of {totalSteps} steps completed ({progressPercent}%)
              </div>
              <div className="tutorial-progress-mini">
                <div
                  className="tutorial-progress-fill"
                  style={{
                    width: `${progressPercent}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, var(--brand-terracotta), var(--accent-sage))',
                    borderRadius: 'var(--radius-full)',
                    transition: 'width 250ms ease'
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              {steps.map(step => {
                const isDone = completedSteps.includes(step.num);
                return (
                  <div
                    key={step.num}
                    className={`tutorial-step-item ${isDone ? 'active' : ''}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      width: '100%',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => toggleStep(step.num)}
                      aria-label={`Mark ${step.title} complete`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '1.15rem',
                        height: '1.15rem',
                        borderRadius: '4px',
                        border: isDone ? 'none' : '1.5px solid var(--border-strong)',
                        backgroundColor: isDone ? 'var(--status-emerald)' : 'transparent',
                        color: '#fff',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        flexShrink: 0,
                        cursor: 'pointer',
                      }}
                    >
                      {isDone && '✓'}
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollToStep(step.num)}
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        textAlign: 'left',
                        flex: 1,
                        fontFamily: 'inherit',
                        color: 'inherit',
                        fontSize: 'inherit',
                        fontWeight: 'inherit',
                      }}
                    >
                      {step.title}
                    </button>
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: 'var(--space-6)', paddingTop: 'var(--space-4)', borderTop: '1px solid var(--border-subtle)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              <div>Author: {post.author.name}</div>
              <div>Estimated Time: {post.readTime}</div>
              {post.tags && post.tags.length > 0 && (
                <div style={{ marginTop: '0.4rem', display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                  {post.tags.map(t => (
                    <span key={t} className="badge badge-neutral" style={{ fontSize: '0.7rem' }}>#{t}</span>
                  ))}
                </div>
              )}
            </div>
          </aside>

          {/* Right Content: Step Execution */}
          <article>
            
            <header style={{ marginBottom: 'var(--space-6)' }}>
              <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-3)' }}>
                <span className="badge badge-tutorial">Step-by-step masterclass</span>
                <span className="badge badge-neutral">⏱️ {post.readTime}</span>
              </div>
              <h1 className="title-page">
                {post.title}
              </h1>
              {post.summary && (
                <p className="text-secondary" style={{ fontSize: '1.05rem', marginTop: 'var(--space-2)', lineHeight: 1.6 }}>
                  {post.summary}
                </p>
              )}

              {/* Author Info */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: 'var(--space-4) 0',
                borderTop: '1px solid var(--border-subtle)',
                borderBottom: '1px solid var(--border-subtle)',
                margin: 'var(--space-4) 0',
                flexWrap: 'wrap',
                gap: 'var(--space-3)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img style={{ width: '2.5rem', height: '2.5rem', borderRadius: 'var(--radius-full)', objectFit: 'cover' }} src={post.author.avatar} alt={post.author.name} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main)' }}>{post.author.name}</div>
                    <div style={{ fontSize: '0.775rem', color: 'var(--text-muted)' }}>{post.author.role || 'Staff Engineer'} • {post.publishedAt}</div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                  <StoryInteractions
                    postId={post.id}
                    initialRelates={post.relates}
                    slug={post.slug}
                    title={post.title}
                  />
                </div>
              </div>
            </header>

            {introText && (
              <div className="card" style={{ marginBottom: 'var(--space-6)', padding: 'var(--space-6)', borderLeft: '4px solid var(--accent-sage)' }}>
                <div style={{ fontWeight: 700, fontSize: '0.95rem', marginBottom: '0.5rem', color: 'var(--text-main)' }}>
                  Overview &amp; Prerequisites
                </div>
                <MarkdownRenderer content={introText} />
              </div>
            )}

            {/* Render aligned tutorial steps */}
            {steps.map((step) => {
              const isDone = completedSteps.includes(step.num);

              return (
                <section key={step.num} id={`step-${step.num}`} className="card" style={{ marginBottom: 'var(--space-6)', padding: 'var(--space-6)', scrollMarginTop: '80px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="badge badge-tutorial">Step {step.num < 10 ? `0${step.num}` : step.num}</span>
                    <span className="text-muted" style={{ fontSize: '0.8rem' }}>Checklist item</span>
                  </div>

                  <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 'var(--space-3) 0 var(--space-3)' }}>
                    {step.title}
                  </h2>

                  {step.body && <MarkdownRenderer content={step.body} />}

                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-4)' }}>
                    <button
                      type="button"
                      onClick={() => toggleStep(step.num)}
                      className={`btn btn-sm ${isDone ? 'btn-secondary' : 'btn-primary'}`}
                      style={{ borderRadius: 'var(--radius-full)' }}
                    >
                      {isDone ? 'Completed ✓ (Click to undo)' : `Mark Step ${step.num} Complete`}
                    </button>
                  </div>
                </section>
              );
            })}

            {/* Comments & Discussion */}
            <div style={{ marginTop: 'var(--space-8)' }}>
              <StoryComments postId={post.id} />
            </div>

          </article>

        </div>

      </div>
    </main>
  );
}
