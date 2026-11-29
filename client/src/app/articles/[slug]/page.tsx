import Link from 'next/link';
import { notFound } from 'next/navigation';
import { fetchPostBySlug } from '@/lib/api';
import StoryInteractions from '@/Components/StoryInteractions';
import StoryComments from '@/Components/StoryComments';

interface ArticlePageProps {
  params: Promise<{ slug: string }>;
}

export default async function ArticleReaderPage({ params }: ArticlePageProps) {
  const { slug } = await params;
  const post = await fetchPostBySlug(slug);

  if (!post) {
    notFound();
  }

  return (
    <main className="page-wrapper">
      <div className="container-narrow">
        
        <article>
          {/* Header */}
          <header style={{ marginBottom: 'var(--space-8)' }}>
            <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-3)', fontSize: '0.8rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
              <span className="badge badge-neutral">{post.category || 'editorial'}</span>
              <span>{(post.tags && post.tags.length > 0 ? post.tags.join(' • ') : 'Productivity')} • {post.readTime} • {post.publishedAt}</span>
            </div>

            <h1 className="title-page" style={{ fontSize: 'clamp(2rem, 3.2vw, 2.75rem)', lineHeight: 1.25, marginBottom: 'var(--space-4)' }}>
              {post.title}
            </h1>

            <p className="text-secondary" style={{ fontSize: '1.15rem', lineHeight: 1.65, marginBottom: 'var(--space-6)' }}>
              {post.summary}
            </p>

            {/* Author Info */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: 'var(--space-4) 0',
              borderTop: '1px solid var(--border-subtle)',
              borderBottom: '1px solid var(--border-subtle)',
              flexWrap: 'wrap',
              gap: 'var(--space-3)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img style={{ width: '2.5rem', height: '2.5rem', borderRadius: 'var(--radius-full)', objectFit: 'cover' }} src={post.author.avatar} alt={post.author.name} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main)' }}>{post.author.name}</div>
                  <div style={{ fontSize: '0.775rem', color: 'var(--text-muted)' }}>{post.author.role || 'Staff Engineer'}</div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                <StoryInteractions
                  postId={post.id}
                  slug={post.slug}
                  title={post.title}
                  initialRelates={post.relates}
                  showShare={false}
                  layout="row"
                />
              </div>
            </div>
          </header>

          {/* Prose Reading Content */}
          <div className="prose" style={{ fontSize: '1.125rem', lineHeight: 1.85, color: 'var(--text-main)' }}>
            {post.content ? (
              post.content.split('\n\n').map((paragraph, idx) => {
                const trimmed = paragraph.trim();
                if (trimmed.startsWith('## ')) {
                  return <h2 key={idx}>{trimmed.replace('## ', '')}</h2>;
                }
                if (trimmed.startsWith('> ')) {
                  return <blockquote key={idx}>{trimmed.replace('> ', '')}</blockquote>;
                }
                if (trimmed.startsWith('```')) {
                  return (
                    <pre key={idx} className="code-pre" style={{ margin: 'var(--space-4) 0' }}>
                      <code>{trimmed.replace(/```[a-z]*\n?/g, '')}</code>
                    </pre>
                  );
                }
                return <p key={idx}>{trimmed}</p>;
              })
            ) : (
              <p>{post.summary || 'No further content available for this story.'}</p>
            )}
          </div>

          {/* Claps & Share Bar */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 'var(--space-5) 0',
            marginTop: 'var(--space-8)',
            borderTop: '1px solid var(--border-subtle)',
            borderBottom: '1px solid var(--border-subtle)',
            flexWrap: 'wrap',
            gap: 'var(--space-3)'
          }}>
            <StoryInteractions
              postId={post.id}
              slug={post.slug}
              title={post.title}
              initialRelates={post.relates}
              showShare={true}
              layout="bar"
            />
            <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
              <Link href="/articles" className="btn btn-secondary btn-sm" style={{ borderRadius: 'var(--radius-full)' }}>← Back to Articles</Link>
            </div>
          </div>

          {/* Threaded Discussion Section */}
          <StoryComments postId={post.id} />

        </article>

      </div>
    </main>
  );
}
