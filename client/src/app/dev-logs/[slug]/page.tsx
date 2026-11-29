import Link from 'next/link';
import { notFound } from 'next/navigation';
import StoryInteractions from '@/Components/StoryInteractions';
import StoryComments from '@/Components/StoryComments';
import { fetchPostBySlug } from '@/lib/api';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps) {
  const { slug } = await params;
  const post = await fetchPostBySlug(slug);
  return {
    title: `${post?.title || slug} — Pending Push Dev Log`,
    description: post?.summary || 'Technical notes, architectural RFCs, latency benchmarks, and code diffs.'
  };
}

export default async function DevLogDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const post = await fetchPostBySlug(slug);

  if (!post) {
    notFound();
  }

  const postId = post.id;
  const postTitle = post.title;
  const authorName = post.author.name;
  const authorAvatar = post.author.avatar;
  const relatesCount = post.relates;
  const readTime = post.readTime;
  const publishedAt = post.publishedAt;

  const headings = post.content
    ? post.content
        .split('\n')
        .filter(l => l.startsWith('## '))
        .map(l => l.replace('## ', '').trim())
    : [];

  return (
    <main className="page-wrapper">
      <div className="container">

        {/* Breadcrumbs */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: 'var(--space-4)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          <Link href="/dev-logs">Dev Logs</Link>
          <span>/</span>
          <span style={{ color: 'var(--text-main)', maxWidth: '400px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {postTitle}
          </span>
        </div>

        <div className="dev-view-grid">
          
          {/* Left: Technical Article */}
          <article>
            
            <header style={{ marginBottom: 'var(--space-6)' }}>
              <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-2)', flexWrap: 'wrap' }}>
                <span className="badge badge-dev">{post.category || 'dev-log'}</span>
                {post.tags && post.tags.length > 0 ? (
                  post.tags.map((t) => (
                    <span key={t} className="badge badge-neutral">{t}</span>
                  ))
                ) : null}
              </div>

              <h1 className="title-page" style={{ fontSize: 'clamp(1.85rem, 3vw, 2.45rem)', marginBottom: 'var(--space-3)' }}>
                {postTitle}
              </h1>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 'var(--space-3)', fontSize: '0.825rem', color: 'var(--text-muted)', paddingBottom: 'var(--space-4)', borderBottom: '1px solid var(--border-subtle)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    style={{ width: '1.75rem', height: '1.75rem', borderRadius: '999px', objectFit: 'cover' }}
                    src={authorAvatar}
                    alt={authorName}
                  />
                  <span style={{ color: 'var(--text-main)', fontWeight: 600 }}>{authorName}</span>
                  <span>•</span>
                  <span>{readTime}</span>
                  <span>•</span>
                  <span>{publishedAt}</span>
                </div>

                <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                  <StoryInteractions
                    postId={postId}
                    slug={slug}
                    title={postTitle}
                    initialRelates={relatesCount}
                    showShare={false}
                    layout="row"
                  />
                </div>
              </div>
            </header>

            {/* Technical Content */}
            <div className="prose">
              {post.content ? (
                post.content.split('\n\n').map((block, idx) => {
                  const trimmed = block.trim();
                  if (trimmed.startsWith('## ')) {
                    const id = trimmed.replace('## ', '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
                    return <h2 id={id} key={idx}>{trimmed.replace('## ', '')}</h2>;
                  }
                  if (trimmed.startsWith('> ')) {
                    return <blockquote key={idx}>{trimmed.replace('> ', '')}</blockquote>;
                  }
                  if (trimmed.startsWith('```')) {
                    return (
                      <div key={idx} className="code-container" style={{ margin: 'var(--space-4) 0' }}>
                        <pre className="code-pre">
                          <code>{trimmed.replace(/```[a-z]*\n?/g, '')}</code>
                        </pre>
                      </div>
                    );
                  }
                  return <p key={idx}>{trimmed}</p>;
                })
              ) : (
                <p>{post.summary || 'No further notes provided for this dev log.'}</p>
              )}
            </div>

            {/* Bottom Interactions Bar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: 'var(--space-5) 0',
                marginTop: 'var(--space-8)',
                borderTop: '1px solid var(--border-subtle)',
                borderBottom: '1px solid var(--border-subtle)',
                flexWrap: 'wrap',
                gap: 'var(--space-3)'
              }}
            >
              <StoryInteractions
                postId={postId}
                slug={slug}
                title={postTitle}
                initialRelates={relatesCount}
                showShare={true}
                layout="bar"
              />
              <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                <Link href="/dev-logs" className="btn btn-secondary btn-sm" style={{ borderRadius: 'var(--radius-full)' }}>← Back to Dev Logs</Link>
              </div>
            </div>

            {/* Threaded Discussion Section */}
            <StoryComments postId={postId} />
          </article>

          {/* Right: Sticky Table of Contents & Metadata */}
          <aside>
            <div style={{ position: 'sticky', top: '5.5rem', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              
              {headings.length > 0 && (
                <div className="sidebar-widget">
                  <div className="sidebar-title">
                    <span>On This Page</span>
                  </div>
                  <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', fontSize: '0.85rem' }}>
                    {headings.map((h, i) => {
                      const id = h.toLowerCase().replace(/[^a-z0-9]+/g, '-');
                      return (
                        <li key={i}>
                          <a href={`#${id}`} style={{ color: 'var(--text-secondary)' }}>{h}</a>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              <div className="sidebar-widget">
                <div className="sidebar-title">
                  <span>Log Details</span>
                </div>
                <div style={{ fontSize: '0.825rem', display: 'flex', flexDirection: 'column', gap: '0.4rem', color: 'var(--text-secondary)' }}>
                  <div>Category: <code style={{ textTransform: 'capitalize' }}>{post.category}</code></div>
                  <div>Read Time: <code>{post.readTime}</code></div>
                  <div>Published: <code>{post.publishedAt}</code></div>
                  {post.tags && post.tags.length > 0 && (
                    <div>Tags: <code>{post.tags.join(', ')}</code></div>
                  )}
                </div>
              </div>

            </div>
          </aside>

        </div>

      </div>
    </main>
  );
}
