'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTheme } from '@/Components/ThemeProvider';
import { useAuth } from '@/lib/auth-context';
import { buildAuthHref, getCurrentRelativeUrl } from '@/lib/redirect-utils';
import { fetchUserPreferences, updateUserPreferences, UserPreferences } from '@/lib/api';
import { useLocalStorageValue, setLocalStorageValue } from '@/lib/storage-store';

const DEFAULT_PREFERENCES: UserPreferences = {
  privacy: {
    isPrivate: false,
    showActivityHeatmap: true,
    showFollowersList: true,
    showReadingList: true,
  },
  appearance: {
    theme: 'light',
    fontFamily: 'sans',
    codeLigatures: true,
  },
  notifications: {
    emailDigest: true,
    newFollower: true,
    newComment: true,
  },
};

export default function PreferencesPage() {
  const router = useRouter();
  const { user, token, isAuthenticated, isLoading } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [prefs, setPrefs] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const lineNumbers = useLocalStorageValue('devlogs_code_line_numbers', 'true') === 'true';
  const [saveMessage, setSaveMessage] = useState('');
  const [saveError, setSaveError] = useState('');
  const msgTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace(buildAuthHref('/login', getCurrentRelativeUrl()));
    }
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    if (!isAuthenticated || !token) return;
    fetchUserPreferences(token).then(loaded => {
      if (loaded) {
        setPrefs(loaded);
      }
    });
  }, [isAuthenticated, token]);

  const showSaved = (msg: string) => {
    setSaveMessage(msg);
    setSaveError('');
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
    msgTimerRef.current = setTimeout(() => setSaveMessage(''), 2500);
  };

  const persistPreferences = async (patch: Parameters<typeof updateUserPreferences>[0], nextState: UserPreferences) => {
    const previous = prefs;
    setPrefs(nextState);
    setSaveError('');

    const res = await updateUserPreferences(patch, token);
    if (!res.success) {
      setPrefs(previous);
      setSaveError(res.message || 'Unable to save preference update.');
      return;
    }
    if (res.preferences) {
      setPrefs(res.preferences);
    }
    showSaved('Preferences saved');
  };

  const handleThemeSelect = (targetTheme: 'light' | 'dark') => {
    if (theme !== targetTheme) {
      toggleTheme();
    }
    const nextState: UserPreferences = {
      ...prefs,
      appearance: { ...prefs.appearance, theme: targetTheme },
    };
    void persistPreferences({ appearance: { theme: targetTheme } }, nextState);
  };

  const handleToggleLigatures = (checked: boolean) => {
    const nextState: UserPreferences = {
      ...prefs,
      appearance: { ...prefs.appearance, codeLigatures: checked },
    };
    void persistPreferences({ appearance: { codeLigatures: checked } }, nextState);
  };

  const handleTogglePrivacy = (key: keyof UserPreferences['privacy'], checked: boolean) => {
    const nextState: UserPreferences = {
      ...prefs,
      privacy: { ...prefs.privacy, [key]: checked },
    };
    void persistPreferences({ privacy: { [key]: checked } }, nextState);
  };

  const handleToggleNotification = (key: keyof UserPreferences['notifications'], checked: boolean) => {
    const nextState: UserPreferences = {
      ...prefs,
      notifications: { ...prefs.notifications, [key]: checked },
    };
    void persistPreferences({ notifications: { [key]: checked } }, nextState);
  };

  const handleToggleLineNumbers = (checked: boolean) => {
    setLocalStorageValue('devlogs_code_line_numbers', String(checked));
    showSaved('Editor display setting saved');
  };

  if (isLoading || !isAuthenticated) {
    return (
      <main className="page-wrapper">
        <div className="container" style={{ padding: 'var(--space-12) 0', textAlign: 'center' }}>
          <div style={{ fontSize: '1.25rem', color: 'var(--text-muted)' }}>Loading preferences...</div>
        </div>
      </main>
    );
  }

  return (
    <main className="page-wrapper">
      <div className="container">

        <div className="settings-layout">
          
          <aside className="settings-sidebar">
            <Link href="/settings" className="settings-tab-link">Profile &amp; Credentials</Link>
            <Link href="/preferences" className="settings-tab-link active">Display Preferences</Link>
            {user?.username && (
              <Link href={`/profile/${user.username}`} className="settings-tab-link">View Public Profile</Link>
            )}
          </aside>

          <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>

            {(saveMessage || saveError) && (
              <div
                role={saveError ? 'alert' : 'status'}
                style={{
                  padding: '0.7rem 1rem',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  backgroundColor: saveError ? 'rgba(225, 29, 72, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                  color: saveError ? 'var(--accent-rose)' : 'var(--status-emerald)',
                }}
              >
                {saveError || `✓ ${saveMessage}`}
              </div>
            )}
            
            {/* Theme */}
            <div className="card" style={{ padding: 'var(--space-8)' }}>
              <h2 className="title-section" style={{ fontSize: '1.15rem', marginBottom: '0.25rem' }}>Theme Mood</h2>
              <p className="text-secondary" style={{ fontSize: '0.9rem', marginBottom: 'var(--space-5)' }}>
                Select your reading palette. Both modes are calibrated for warm eye comfort with sunset tangerine accents.
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)' }}>
                <div
                  className="card"
                  style={{
                    cursor: 'pointer',
                    textAlign: 'center',
                    borderColor: theme === 'light' ? 'var(--brand-terracotta)' : 'var(--border-card)',
                    padding: 'var(--space-6)',
                    borderRadius: 'var(--radius-lg)'
                  }}
                  onClick={() => handleThemeSelect('light')}
                >
                  <div style={{ fontSize: '1.5rem', marginBottom: '0.4rem', color: 'var(--brand-terracotta)' }}>
                    ☀️
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main)' }}>Warm Parchment</div>
                  <div className="text-muted" style={{ fontSize: '0.8rem', marginTop: '0.2rem' }}>Cozy daytime reading</div>
                </div>

                <div
                  className="card"
                  style={{
                    cursor: 'pointer',
                    textAlign: 'center',
                    borderColor: theme === 'dark' ? 'var(--brand-terracotta)' : 'var(--border-card)',
                    padding: 'var(--space-6)',
                    borderRadius: 'var(--radius-lg)'
                  }}
                  onClick={() => handleThemeSelect('dark')}
                >
                  <div style={{ fontSize: '1.5rem', marginBottom: '0.4rem', color: 'var(--brand-terracotta)' }}>
                    🌙
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main)' }}>Midnight Slate</div>
                  <div className="text-muted" style={{ fontSize: '0.8rem', marginTop: '0.2rem' }}>Cozy low-strain dark mode</div>
                </div>
              </div>
            </div>

            {/* Code formatting */}
            <div className="card" style={{ padding: 'var(--space-8)' }}>
              <h2 className="title-section" style={{ fontSize: '1.15rem', marginBottom: 'var(--space-4)' }}>Dev Code Preferences</h2>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-main)' }}>Enable Code Font Ligatures (=&gt;, !==, ===)</div>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Uses JetBrains Mono ligatures</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.appearance.codeLigatures}
                    onChange={(e) => handleToggleLigatures(e.target.checked)}
                    style={{ transform: 'scale(1.2)', cursor: 'pointer' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-main)' }}>Show Line Numbers in Code Snippets</div>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Display gutter markers for long diffs</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={lineNumbers}
                    onChange={(e) => handleToggleLineNumbers(e.target.checked)}
                    style={{ transform: 'scale(1.2)', cursor: 'pointer' }}
                  />
                </div>
              </div>
            </div>

            {/* Privacy & Notifications */}
            <div className="card" style={{ padding: 'var(--space-8)' }}>
              <h2 className="title-section" style={{ fontSize: '1.15rem', marginBottom: 'var(--space-4)' }}>Privacy &amp; Notifications</h2>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-main)' }}>Private Profile Mode</div>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Hide detailed activity and reading sections from visitors</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.privacy.isPrivate}
                    onChange={(e) => handleTogglePrivacy('isPrivate', e.target.checked)}
                    style={{ transform: 'scale(1.2)', cursor: 'pointer' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-main)' }}>Show Activity Heatmap</div>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Display your public contribution calendar</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.privacy.showActivityHeatmap}
                    onChange={(e) => handleTogglePrivacy('showActivityHeatmap', e.target.checked)}
                    style={{ transform: 'scale(1.2)', cursor: 'pointer' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-main)' }}>New Follower &amp; Comment Alerts</div>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Receive alerts when readers follow you or reply to stories</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.notifications.newComment}
                    onChange={(e) => handleToggleNotification('newComment', e.target.checked)}
                    style={{ transform: 'scale(1.2)', cursor: 'pointer' }}
                  />
                </div>
              </div>
            </div>

          </section>

        </div>

      </div>
    </main>
  );
}
