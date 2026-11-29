import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="page-wrapper" style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="container-narrow" style={{ textAlign: 'center', padding: 'var(--space-12) var(--space-4)' }}>
        
        {/* Tangerine 404 Visual Icon */}
        <div
          style={{
            width: '4rem',
            height: '4rem',
            margin: '0 auto var(--space-5)',
            borderRadius: 'var(--radius-full)',
            backgroundColor: 'rgba(249, 115, 22, 0.12)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--brand-terracotta)'
          }}
        >
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        </div>

        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem', color: 'var(--brand-terracotta)', fontWeight: 700, letterSpacing: '0.05em', marginBottom: 'var(--space-2)' }}>
          HTTP 404 • ROUTE OR RECORD NOT FOUND
        </div>

        <h1 className="title-page" style={{ fontSize: 'clamp(2rem, 3.5vw, 2.75rem)', marginBottom: 'var(--space-3)' }}>
          This push does not exist
        </h1>

        <p className="text-secondary" style={{ maxWidth: '480px', margin: '0 auto var(--space-8)', fontSize: '1.05rem', lineHeight: 1.6 }}>
          The requested article, dev log, or resource could not be found. It may have been redacted, moved, or never published to the main branch.
        </p>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
          <Link href="/" className="btn btn-primary" style={{ borderRadius: 'var(--radius-full)', padding: '0.6rem 1.4rem' }}>
            Return to Feed
          </Link>
          <Link href="/articles" className="btn btn-secondary" style={{ borderRadius: 'var(--radius-full)', padding: '0.6rem 1.4rem' }}>
            Explore Articles
          </Link>
        </div>

      </div>
    </main>
  );
}
