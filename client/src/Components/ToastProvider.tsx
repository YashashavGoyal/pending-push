'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastAction {
  label: string;
  href?: string;
  onClick?: () => void;
}

export interface ToastOptions {
  title?: string;
  description: string;
  variant?: ToastVariant;
  durationMs?: number;
  action?: ToastAction;
}

interface ToastItem extends Required<Pick<ToastOptions, 'description' | 'variant'>> {
  id: string;
  title?: string;
  durationMs: number;
  action?: ToastAction;
}

export interface ToastApi {
  show: (input: ToastOptions | string) => string;
  info: (description: string, options?: Omit<ToastOptions, 'description' | 'variant'>) => string;
  success: (description: string, options?: Omit<ToastOptions, 'description' | 'variant'>) => string;
  warning: (description: string, options?: Omit<ToastOptions, 'description' | 'variant'>) => string;
  error: (description: string, options?: Omit<ToastOptions, 'description' | 'variant'>) => string;
  dismiss: (id?: string) => void;
}

interface ToastContextValue {
  toast: ToastApi;
  dismissToast: (id?: string) => void;
}

let toastSequence = 0;

const DEFAULT_DURATION_MS = 4800;
const MAX_VISIBLE_TOASTS = 4;

const VARIANT_STYLES: Record<ToastVariant, { accent: string; badgeBg: string; label: string }> = {
  info: {
    accent: 'var(--brand-terracotta)',
    badgeBg: 'rgba(217, 119, 6, 0.14)',
    label: 'Notice',
  },
  success: {
    accent: 'var(--status-emerald)',
    badgeBg: 'rgba(16, 185, 129, 0.14)',
    label: 'Done',
  },
  warning: {
    accent: 'var(--brand-terracotta)',
    badgeBg: 'rgba(249, 115, 22, 0.16)',
    label: 'Sign in required',
  },
  error: {
    accent: 'var(--accent-rose)',
    badgeBg: 'rgba(225, 29, 72, 0.14)',
    label: 'Action failed',
  },
};

const ToastContext = createContext<ToastContextValue | null>(null);

function ToastIcon({ variant, color }: { variant: ToastVariant; color: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ width: '1.1rem', height: '1.1rem', flexShrink: 0 }}
      aria-hidden="true"
    >
      {variant === 'success' && <polyline points="20 6 9 17 4 12" />}
      {variant === 'error' && (
        <>
          <circle cx="12" cy="12" r="10" />
          <line x1="15" y1="9" x2="9" y2="15" />
          <line x1="9" y1="9" x2="15" y2="15" />
        </>
      )}
      {variant === 'warning' && (
        <>
          <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </>
      )}
      {variant === 'info' && (
        <>
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="16" x2="12" y2="12" />
          <line x1="12" y1="8" x2="12.01" y2="8" />
        </>
      )}
    </svg>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const clearTimer = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  const dismissToast = useCallback(
    (id?: string) => {
      if (!id) {
        timersRef.current.forEach((t) => clearTimeout(t));
        timersRef.current.clear();
        setToasts([]);
        return;
      }
      clearTimer(id);
      setToasts((prev) => prev.filter((item) => item.id !== id));
    },
    [clearTimer]
  );

  const scheduleDismiss = useCallback(
    (id: string, durationMs: number) => {
      clearTimer(id);
      if (durationMs <= 0) return;
      const timer = setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, durationMs);
      timersRef.current.set(id, timer);
    },
    [clearTimer]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  const pushToast = useCallback(
    (input: ToastOptions | string): string => {
      const normalized: ToastOptions =
        typeof input === 'string' ? { description: input, variant: 'info' } : input;
      const variant = normalized.variant ?? 'info';
      const durationMs = normalized.durationMs ?? DEFAULT_DURATION_MS;
      toastSequence += 1;
      const id = `toast-${Date.now()}-${toastSequence}`;

      const item: ToastItem = {
        id,
        title: normalized.title,
        description: normalized.description,
        variant,
        durationMs,
        action: normalized.action,
      };

      setToasts((prev) => {
        // Deduplicate identical messages clicked repeatedly
        const filtered = prev.filter((t) => {
          const isSame = t.description === item.description && t.variant === item.variant;
          if (isSame) clearTimer(t.id);
          return !isSame;
        });
        const trimmed =
          filtered.length >= MAX_VISIBLE_TOASTS
            ? filtered.slice(filtered.length - MAX_VISIBLE_TOASTS + 1)
            : filtered;
        return [...trimmed, item];
      });

      scheduleDismiss(id, durationMs);
      return id;
    },
    [clearTimer, scheduleDismiss]
  );

  const toast = useMemo<ToastApi>(
    () => ({
      show: (input) => pushToast(input),
      info: (description, options) => pushToast({ ...options, description, variant: 'info' }),
      success: (description, options) => pushToast({ ...options, description, variant: 'success' }),
      warning: (description, options) => pushToast({ ...options, description, variant: 'warning' }),
      error: (description, options) => pushToast({ ...options, description, variant: 'error' }),
      dismiss: (id) => dismissToast(id),
    }),
    [pushToast, dismissToast]
  );

  const contextValue = useMemo<ToastContextValue>(
    () => ({ toast, dismissToast }),
    [toast, dismissToast]
  );

  return (
    <ToastContext.Provider value={contextValue}>
      {children}

      {toasts.length > 0 && (
        <div
          aria-live="polite"
          aria-atomic="false"
          style={{
            position: 'fixed',
            bottom: '1.25rem',
            right: '1.25rem',
            zIndex: 9999,
            display: 'flex',
            flexDirection: 'column',
            gap: '0.65rem',
            width: 'min(390px, calc(100vw - 2rem))',
            pointerEvents: 'none',
          }}
        >
          {toasts.map((item) => {
            const palette = VARIANT_STYLES[item.variant];
            return (
              <div
                key={item.id}
                role={item.variant === 'error' ? 'alert' : 'status'}
                onMouseEnter={() => clearTimer(item.id)}
                onMouseLeave={() => scheduleDismiss(item.id, item.durationMs)}
                style={{
                  pointerEvents: 'auto',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.75rem',
                  padding: '0.85rem 1rem',
                  borderRadius: 'var(--radius-lg)',
                  backgroundColor: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)',
                  borderLeft: `4px solid ${palette.accent}`,
                  boxShadow: '0 14px 34px rgba(0, 0, 0, 0.28)',
                  color: 'var(--text-main)',
                  animation: 'toastSlideIn 180ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                <div
                  style={{
                    width: '1.85rem',
                    height: '1.85rem',
                    borderRadius: 'var(--radius-full)',
                    backgroundColor: palette.badgeBg,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    marginTop: '0.05rem',
                  }}
                >
                  <ToastIcon variant={item.variant} color={palette.accent} />
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  {item.title && (
                    <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.15rem', color: 'var(--text-main)' }}>
                      {item.title}
                    </div>
                  )}
                  <div style={{ fontSize: '0.825rem', lineHeight: 1.45, color: 'var(--text-secondary)' }}>
                    {item.description}
                  </div>
                  {item.action && (
                    <div style={{ marginTop: '0.55rem' }}>
                      {item.action.href ? (
                        <Link
                          href={item.action.href}
                          onClick={() => dismissToast(item.id)}
                          className="btn btn-primary btn-sm"
                          style={{
                            borderRadius: 'var(--radius-full)',
                            padding: '0.25rem 0.75rem',
                            fontSize: '0.775rem',
                            fontWeight: 700,
                          }}
                        >
                          {item.action.label}
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            item.action?.onClick?.();
                            dismissToast(item.id);
                          }}
                          className="btn btn-primary btn-sm"
                          style={{
                            borderRadius: 'var(--radius-full)',
                            padding: '0.25rem 0.75rem',
                            fontSize: '0.775rem',
                            fontWeight: 700,
                          }}
                        >
                          {item.action.label}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => dismissToast(item.id)}
                  aria-label="Dismiss notification"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: '0.15rem',
                    fontSize: '0.9rem',
                    lineHeight: 1,
                    flexShrink: 0,
                  }}
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
}

const noopToast: ToastApi = {
  show: () => '',
  info: () => '',
  success: () => '',
  warning: () => '',
  error: () => '',
  dismiss: () => {},
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return { toast: noopToast, dismissToast: () => {} };
  }
  return ctx;
}
