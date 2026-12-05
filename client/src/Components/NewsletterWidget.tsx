'use client';

import { useState } from 'react';

export default function NewsletterWidget() {
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubscribed(true);
    setEmail('');
  };

  if (subscribed) {
    return (
      <div
        role="status"
        style={{
          padding: '0.75rem 0.9rem',
          borderRadius: 'var(--radius-md)',
          backgroundColor: 'rgba(16, 185, 129, 0.1)',
          color: 'var(--status-emerald)',
          fontSize: '0.825rem',
          fontWeight: 600,
        }}
      >
        ✓ Thanks! Digest updates are currently managed via your Account Display Preferences.
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="form-input"
        placeholder="developer@company.com"
        required
        style={{ fontSize: '0.825rem', padding: '0.5rem 0.75rem', borderRadius: 'var(--radius-md)' }}
      />
      <button type="submit" className="btn btn-primary btn-sm" style={{ borderRadius: 'var(--radius-full)' }}>
        Subscribe Free
      </button>
    </form>
  );
}
