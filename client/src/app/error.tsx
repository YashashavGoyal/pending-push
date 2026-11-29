'use client';

import { useEffect } from 'react';
import Link from 'next/link';

interface ErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorBoundary({ error, reset }: ErrorProps) {
  useEffect(() => {
    // Log unexpected client exceptions for telemetry
    console.error('Unhandled App Router client error:', error);
  }, [error]);

  return (
    <main className="page-wrapper" style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="container-narrow" style={{ textAlign: 'center', padding: 'var(--space-12) var(--space-4)' }}>
        
        {/* Error Shield Icon */}
        <div
          style={{
            width: '4rem',
            height: '4rem',
            margin: '0 auto var(--space-5)',
            borderRadius: 'var(--radius-full)',
            backgroundColor: 'rgba(239, 68, 68, 0.12)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--accent-rose)'
          }}
        >
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
        </div>

        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem', color: 'var(--accent-rose)', fontWeight: 700, letterSpacing: '0.05em', marginBottom: 'var(--space-2)' }}>
          APPLICATION EXCEPTION • RENDERING ERROR
        </div>

        <h1 className="title-page" style={{ fontSize: 'clamp(1.85rem, 3vw, 2.5rem)', marginBottom: 'var(--space-3)' }}>
          Something went wrong
        </h1>

        <p className="text-secondary" style={{ maxWidth: '480px', margin: '0 auto var(--space-6)', fontSize: '1rem', lineHeight: 1.6 }}>
          An unhandled error occurred while rendering this page segment. The error has been captured.
        </p>

        {error.digest && (
          <div style={{ margin: '0 auto var(--space-6)', maxWidth: '400px' }}>
            <code style={{ fontSize: '0.8rem', padding: '0.35rem 0.75rem', backgroundColor: 'var(--bg-subtle)', borderRadius: 'var(--radius-sm)', color: 'var(--text-muted)' }}>
              Digest: {error.digest}
            </code>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
          <button
            onClick={() => reset()}
            className="btn btn-primary"
            style={{ borderRadius: 'var(--radius-full)', padding: '0.6rem 1.4rem' }}
          >
            Try Again
          </button>
          <Link href="/" className="btn btn-secondary" style={{ borderRadius: 'var(--radius-full)', padding: '0.6rem 1.4rem' }}>
            Return to Feed
          </Link>
        </div>

      </div>
    </main>
  );
}
