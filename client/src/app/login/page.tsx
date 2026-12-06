'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { loginUser, requestPasswordReset } from '@/lib/api';
import { buildAuthHref, describeRedirectTarget, getSafeRedirectPath } from '@/lib/redirect-utils';
import PasswordInput from '@/Components/PasswordInput';
import { useToast } from '@/Components/ToastProvider';

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext =
    searchParams.get('next') || searchParams.get('redirect') || searchParams.get('returnTo');
  const redirectTarget = getSafeRedirectPath(rawNext, '/dashboard');
  const targetLabel = describeRedirectTarget(redirectTarget);
  const registerHref = buildAuthHref('/register', rawNext);
  const { login, isAuthenticated, isLoading } = useAuth();
  const { toast } = useToast();
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasSubmittedRef = useRef(false);
  const [showForgotHint, setShowForgotHint] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotMessage, setForgotMessage] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isLoading && isAuthenticated && !hasSubmittedRef.current) {
      router.replace(redirectTarget);
    }
  }, [isLoading, isAuthenticated, redirectTarget, router]);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    try {
      const res = await loginUser({
        email: formData.email,
        password: formData.password,
        role: 'author'
      });

      if (res.success && res.token && res.user) {
        hasSubmittedRef.current = true;
        setSuccessMsg(
          rawNext
            ? `Signed in! Returning you to ${targetLabel}...`
            : res.message || 'Logged in successfully! Redirecting...'
        );
        login(res.token, res.user);

        if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = setTimeout(() => {
          router.replace(redirectTarget);
        }, 700);
      } else {
        setErrorMsg(res.message || 'Invalid credentials. Please verify your email and password.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : undefined;
      setErrorMsg(msg || 'Unable to connect to authentication server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--bg-app)', padding: 'var(--space-6) var(--space-4)' }}>
      
      {/* Top Back Navigation Bar */}
      <div style={{ maxWidth: '440px', width: '100%', margin: '0 auto var(--space-6)' }}>
        <button
          onClick={() => {
            if (window.history.length > 1) {
              router.back();
            } else {
              router.push('/');
            }
          }}
          className="btn btn-secondary btn-sm"
          style={{
            borderRadius: 'var(--radius-full)',
            padding: '0.4rem 0.9rem',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontSize: '0.825rem',
            color: 'var(--text-main)',
            boxShadow: 'var(--shadow-sm)'
          }}
        >
          <span className="icon icon-sm">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
          </span>
          <span>Back</span>
        </button>
      </div>

      <div style={{ maxWidth: '440px', width: '100%', margin: '0 auto', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        
        {/* Brand Kicker */}
        <div style={{ textAlign: 'center', marginBottom: 'var(--space-6)' }}>
          <Link href="/" style={{ textDecoration: 'none', display: 'inline-block' }}>
            <div
              style={{
                width: '3.25rem',
                height: '3.25rem',
                borderRadius: 'var(--radius-lg)',
                backgroundColor: 'var(--brand-terracotta)',
                color: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 'var(--space-3)',
                boxShadow: 'var(--shadow-sm)'
              }}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: '1.75rem', height: '1.75rem' }}>
                <line x1="6" y1="3" x2="6" y2="15" />
                <circle cx="18" cy="6" r="3" />
                <circle cx="6" cy="18" r="3" />
                <path d="M18 9a9 9 0 0 1-9 9" />
              </svg>
            </div>
          </Link>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.85rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '0.35rem' }}>
            Welcome Back
          </h1>
          <p className="text-secondary" style={{ fontSize: '0.925rem', lineHeight: 1.5 }}>
            Sign in to publish pushes, track masterclasses, and review insights.
          </p>
        </div>

        {/* Card Form */}
        <div className="card" style={{ padding: 'var(--space-8)', borderRadius: 'var(--radius-xl)', boxShadow: 'var(--shadow-card)' }}>

          {rawNext && !successMsg && (
            <div
              style={{
                backgroundColor: 'rgba(249, 115, 22, 0.08)',
                border: '1px solid rgba(249, 115, 22, 0.22)',
                color: 'var(--text-secondary)',
                padding: '0.55rem 0.85rem',
                borderRadius: 'var(--radius-md)',
                fontSize: '0.8rem',
                marginBottom: 'var(--space-4)'
              }}
            >
              Sign in to continue back to <strong style={{ color: 'var(--brand-terracotta)' }}>{targetLabel}</strong>.
            </div>
          )}
          
          {errorMsg && (
            <div
              style={{
                backgroundColor: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: 'var(--accent-rose)',
                padding: '0.65rem 0.85rem',
                borderRadius: 'var(--radius-md)',
                fontSize: '0.85rem',
                marginBottom: 'var(--space-4)'
              }}
            >
              ⚠️ {errorMsg}
            </div>
          )}

          {successMsg && (
            <div
              style={{
                backgroundColor: 'rgba(16, 185, 129, 0.1)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                color: 'var(--status-emerald)',
                padding: '0.65rem 0.85rem',
                borderRadius: 'var(--radius-md)',
                fontSize: '0.85rem',
                marginBottom: 'var(--space-4)',
                fontWeight: 600
              }}
            >
              ✓ {successMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            
            <div>
              <label htmlFor="email" style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Email Address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                value={formData.email}
                onChange={handleChange}
                placeholder="alex@example.com"
                className="form-input"
                style={{ borderRadius: 'var(--radius-md)' }}
              />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                <label htmlFor="password" style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setShowForgotHint(prev => !prev);
                    setForgotEmail(prev => prev || formData.email);
                    setForgotMessage(null);
                  }}
                  style={{
                    fontSize: '0.775rem',
                    color: 'var(--brand-terracotta)',
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    textDecoration: 'underline'
                  }}
                >
                  Forgot?
                </button>
              </div>
              {showForgotHint && (
                <div
                  style={{
                    fontSize: '0.8rem',
                    color: 'var(--text-secondary)',
                    backgroundColor: 'var(--bg-subtle)',
                    padding: '0.75rem',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-subtle)',
                    marginBottom: '0.65rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem',
                  }}
                >
                  <div>Enter your account email to receive a 15-minute password reset link:</div>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <input
                      type="email"
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="form-input"
                      style={{ flex: 1, padding: '0.35rem 0.65rem', fontSize: '0.825rem' }}
                    />
                    <button
                      type="button"
                      disabled={forgotLoading || !forgotEmail.includes('@')}
                      onClick={async () => {
                        setForgotLoading(true);
                        const res = await requestPasswordReset(forgotEmail);
                        setForgotLoading(false);
                        setForgotMessage(res.message);
                        if (res.success) {
                          toast.info(res.message, { title: 'Password reset requested' });
                        } else {
                          toast.error(res.message);
                        }
                      }}
                      className="btn btn-secondary btn-sm"
                      style={{ borderRadius: 'var(--radius-md)', whiteSpace: 'nowrap' }}
                    >
                      {forgotLoading ? 'Sending...' : 'Send Link'}
                    </button>
                  </div>
                  {forgotMessage && (
                    <div style={{ fontSize: '0.775rem', color: 'var(--status-emerald)', fontWeight: 600 }}>
                      {forgotMessage}
                    </div>
                  )}
                </div>
              )}
              <PasswordInput
                id="password"
                name="password"
                required
                autoComplete="current-password"
                value={formData.password}
                onChange={handleChange}
                placeholder="Enter password..."
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary"
              style={{
                borderRadius: 'var(--radius-full)',
                padding: '0.7rem 1.25rem',
                fontSize: '0.95rem',
                fontWeight: 700,
                marginTop: 'var(--space-2)'
              }}
            >
              {loading ? 'Authenticating...' : 'Sign in to Pending Push'}
            </button>

          </form>

          <div style={{ textAlign: 'center', marginTop: 'var(--space-6)', paddingTop: 'var(--space-4)', borderTop: '1px solid var(--border-subtle)', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Don&apos;t have an account?{' '}
            <Link href={registerHref} style={{ color: 'var(--brand-terracotta)', fontWeight: 700 }}>
              Join Pending Push &rarr;
            </Link>
          </div>

        </div>

      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="page-wrapper">
          <div className="container" style={{ padding: 'var(--space-12) 0', textAlign: 'center', color: 'var(--text-muted)' }}>
            Loading sign-in form...
          </div>
        </main>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
