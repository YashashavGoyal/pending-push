'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Post } from '@/lib/types';
import StoryInteractions from '@/Components/StoryInteractions';
import StoryComments from '@/Components/StoryComments';

interface TutorialRunnerClientProps {
  post: Post;
}

export default function TutorialRunnerClient({ post }: TutorialRunnerClientProps) {
  const [completedSteps, setCompletedSteps] = useState<number[]>([1]);

  // Extract steps from ## headings if present
  const extractedHeadings = post.content
    ? post.content
        .split('\n')
        .filter(l => l.startsWith('## '))
        .map((l, idx) => ({
          num: idx + 1,
          title: l.replace('## ', '').trim()
        }))
    : [];

  const steps = extractedHeadings.length > 0
    ? extractedHeadings
    : [
        { num: 1, title: '1. Setup & Architecture' },
        { num: 2, title: '2. Core Implementation' },
        { num: 3, title: '3. Verification & Benchmark' },
        { num: 4, title: '4. Production Deployment' },
      ];

  const totalSteps = steps.length;
  const progressPercent = Math.round((completedSteps.length / totalSteps) * 100);

  const toggleStep = (stepNum: number) => {
    setCompletedSteps(prev =>
      prev.includes(stepNum) ? prev.filter(s => s !== stepNum) : [...prev, stepNum]
    );
  };

  // Simple section splitter
  const sections = post.content
    ? post.content.split('\n## ').map((sec, idx) => {
        if (idx === 0) return sec;
        return '## ' + sec;
      })
    : [post.content || ''];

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
                  <button
                    key={step.num}
                    onClick={() => toggleStep(step.num)}
                    className={`tutorial-step-item ${isDone ? 'active' : ''}`}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      textAlign: 'left',
                      width: '100%',
                      fontFamily: 'inherit'
                    }}
                  >
                    <span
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
                        marginRight: '0.5rem',
                        flexShrink: 0
                      }}
                    >
                      {isDone && '✓'}
                    </span>
                    <span>{step.title}</span>
                  </button>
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

            {/* Render tutorial sections */}
            {sections.map((sectionContent, idx) => {
              const lines = sectionContent.split('\n');
              const headingLine = lines[0].startsWith('## ') ? lines[0].replace('## ', '') : `Section ${idx + 1}`;
              const bodyLines = lines[0].startsWith('## ') ? lines.slice(1).join('\n') : sectionContent;
              const stepNum = idx + 1;
              const isDone = completedSteps.includes(stepNum);

              return (
                <section key={idx} id={`step-${stepNum}`} className="card" style={{ marginBottom: 'var(--space-6)', padding: 'var(--space-6)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="badge badge-tutorial">Step {stepNum < 10 ? `0${stepNum}` : stepNum}</span>
                    <span className="text-muted" style={{ fontSize: '0.8rem' }}>Checklist item</span>
                  </div>

                  <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 'var(--space-3) 0 var(--space-2)' }}>
                    {headingLine}
                  </h2>
                  <div className="prose text-secondary" style={{ fontSize: '0.925rem', lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>
                    {bodyLines.trim()}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-4)' }}>
                    <button
                      onClick={() => toggleStep(stepNum)}
                      className={`btn btn-sm ${isDone ? 'btn-secondary' : 'btn-primary'}`}
                      style={{ borderRadius: 'var(--radius-full)' }}
                    >
                      {isDone ? 'Completed ✓ (Click to undo)' : `Mark Step ${stepNum} Complete`}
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
