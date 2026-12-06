'use client';

import React, { useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { reportPost } from '@/lib/api';
import { useToast } from './ToastProvider';

const REPORT_REASONS = [
  'Spam or automated abuse',
  'Sensitive credentials or private info leaked',
  'Harassment or targeted hostility',
  'Off-topic or misleading content',
];

export default function ReportButton({ postId }: { postId: string }) {
  const { token } = useAuth();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [submitting, setSubmitting] = useState(false);
  const [reported, setReported] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    setSubmitting(true);
    const res = await reportPost(postId, reason, token);
    setSubmitting(false);

    if (res.success) {
      setReported(true);
      setOpen(false);
      toast.success('Report submitted for moderator review.');
    } else {
      toast.error(res.message);
    }
  };

  if (reported) {
    return (
      <span style={{ fontSize: '0.775rem', color: 'var(--text-muted)' }}>
        Reported ✓
      </span>
    );
  }

  return (
    <div style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        title="Report this content for moderation"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.28rem',
          background: 'none',
          border: 'none',
          color: open ? 'var(--accent-rose)' : 'var(--text-muted)',
          cursor: 'pointer',
          font: 'inherit',
          fontSize: '0.785rem',
          padding: '0.2rem 0.4rem',
        }}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          style={{ width: '0.9rem', height: '0.9rem' }}
          aria-hidden="true"
        >
          <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
          <line x1="4" y1="22" x2="4" y2="15" />
        </svg>
        <span>Report</span>
      </button>

      {open && (
        <form
          onSubmit={handleSubmit}
          className="card"
          style={{
            position: 'absolute',
            right: 0,
            bottom: 'calc(100% + 0.5rem)',
            width: '260px',
            padding: '0.85rem',
            zIndex: 50,
            borderRadius: 'var(--radius-lg)',
            boxShadow: 'var(--shadow-lg)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.55rem',
          }}
        >
          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)' }}>
            Flag for moderation
          </div>
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="form-input"
            style={{ fontSize: '0.775rem', padding: '0.35rem 0.5rem' }}
          >
            {REPORT_REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem' }}>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="btn btn-secondary btn-sm"
              style={{ fontSize: '0.75rem', padding: '0.2rem 0.6rem' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary btn-sm"
              style={{ fontSize: '0.75rem', padding: '0.2rem 0.7rem' }}
            >
              {submitting ? 'Sending...' : 'Submit'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
