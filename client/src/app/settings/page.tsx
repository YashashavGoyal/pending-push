'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { buildAuthHref, getCurrentRelativeUrl } from '@/lib/redirect-utils';
import { fetchActiveSessions, revokeSession, revokeOtherSessions, DeviceSession, updateUserProfile, fetchUserProfile } from '@/lib/api';

const DEFAULT_AVATAR = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80';

export default function SettingsPage() {
  const router = useRouter();
  const { user, token, login, isAuthenticated, isLoading } = useAuth();

  const [activeTab, setActiveTab] = useState<'profile' | 'sessions'>('profile');

  // Profile Form state (tracks only dirty overrides on top of loaded user/profile)
  const [draftName, setDraftName] = useState<string | null>(null);
  const [draftAvatarUrl, setDraftAvatarUrl] = useState<string | null>(null);
  const [draftBio, setDraftBio] = useState<string | null>(null);
  const [loadedBio, setLoadedBio] = useState<string | undefined>(undefined);
  const [loadedAvatarUrl, setLoadedAvatarUrl] = useState<string | undefined>(undefined);
  const name = draftName ?? user?.name ?? '';
  const avatarUrl = draftAvatarUrl ?? loadedAvatarUrl ?? user?.avatarUrl ?? user?.avatar ?? '';
  const bio = draftBio ?? loadedBio ?? user?.bio ?? '';
  const setName = (val: string) => setDraftName(val);
  const setAvatarUrl = (val: string) => setDraftAvatarUrl(val);
  const setBio = (val: string) => setDraftBio(val);

  const [isSaved, setIsSaved] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Sessions state
  const [sessions, setSessions] = useState<DeviceSession[]>([]);
  const [sessionsLoaded, setSessionsLoaded] = useState(false);
  const loadingSessions = activeTab === 'sessions' && !sessionsLoaded;
  const [sessionsMsg, setSessionsMsg] = useState<string | null>(null);
  const [sessionsError, setSessionsError] = useState<string | null>(null);

  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      if (sessionTimerRef.current) clearTimeout(sessionTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace(buildAuthHref('/login', getCurrentRelativeUrl()));
    }
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    if (!user?.username) return;
    let cancelled = false;
    fetchUserProfile(user.username, token).then(prof => {
      if (cancelled || !prof) return;
      if (prof.bio !== undefined) setLoadedBio(prof.bio || '');
      if (prof.avatarUrl !== undefined) setLoadedAvatarUrl(prof.avatarUrl || '');
    });
    return () => {
      cancelled = true;
    };
  }, [user?.username, token]);

  useEffect(() => {
    if (activeTab !== 'sessions') return;
    let cancelled = false;
    fetchActiveSessions(token).then(data => {
      if (cancelled) return;
      setSessions(data);
      setSessionsLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab, token]);

  const scheduleSavedBanner = () => {
    setIsSaved(true);
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => setIsSaved(false), 3000);
  };

  const scheduleSessionsMsg = (msg: string) => {
    setSessionsMsg(msg);
    if (sessionTimerRef.current) clearTimeout(sessionTimerRef.current);
    sessionTimerRef.current = setTimeout(() => setSessionsMsg(null), 3000);
  };

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !token) return;

    setProfileError('');
    setIsSaved(false);
    setSavingProfile(true);

    const trimmedAvatar = avatarUrl.trim();
    const res = await updateUserProfile(
      {
        name: name.trim(),
        bio: bio.trim() || null,
        avatarUrl: trimmedAvatar || null,
      },
      token
    );

    setSavingProfile(false);

    if (!res.success) {
      setProfileError(res.message || 'Failed to update profile.');
      return;
    }

    login(token, {
      ...user,
      name: res.profile?.name || name.trim(),
      bio: res.profile?.bio ?? (bio.trim() || undefined),
      avatar: res.profile?.avatarUrl ?? (trimmedAvatar || undefined),
      avatarUrl: res.profile?.avatarUrl ?? (trimmedAvatar || null),
    });
    scheduleSavedBanner();
  };

  const handleRemoveAvatar = async () => {
    if (!user || !token) return;
    setProfileError('');
    setAvatarUrl('');
    const res = await updateUserProfile({ avatarUrl: null }, token);
    if (!res.success) {
      setProfileError(res.message || 'Failed to remove avatar.');
      return;
    }
    login(token, {
      ...user,
      avatar: undefined,
      avatarUrl: null,
    });
    scheduleSavedBanner();
  };

  const handleRevokeSingle = async (sessionId: string) => {
    setSessionsError(null);
    const ok = await revokeSession(sessionId, token);
    if (!ok) {
      setSessionsError('Failed to revoke session. Please try again.');
      return;
    }
    setSessions(prev => prev.filter(s => s.id !== sessionId));
    scheduleSessionsMsg('Device session revoked successfully.');
  };

  const handleRevokeOthers = async () => {
    setSessionsError(null);
    const ok = await revokeOtherSessions(token);
    if (!ok) {
      setSessionsError('Failed to revoke other device sessions.');
      return;
    }
    setSessions(prev => prev.filter(s => s.isCurrent));
    scheduleSessionsMsg('Logged out from all other remote device sessions.');
  };

  if (isLoading || !isAuthenticated) {
    return (
      <main className="page-wrapper">
        <div className="container" style={{ padding: 'var(--space-12) 0', textAlign: 'center' }}>
          <div style={{ fontSize: '1.25rem', color: 'var(--text-muted)' }}>Loading account settings...</div>
        </div>
      </main>
    );
  }

  return (
    <main className="page-wrapper">
      <div className="container">

        <div className="settings-layout">
          
          {/* Settings Navigation Sidebar */}
          <aside className="settings-sidebar">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`settings-tab-link ${activeTab === 'profile' ? 'active' : ''}`}
              style={{ width: '100%', textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer' }}
            >
              Profile &amp; Credentials
            </button>
            <button
              type="button"
              onClick={() => {
                setSessionsLoaded(false);
                setSessionsError(null);
                setActiveTab('sessions');
              }}
              className={`settings-tab-link ${activeTab === 'sessions' ? 'active' : ''}`}
              style={{ width: '100%', textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer' }}
            >
              Active Devices &amp; Security
            </button>
            <Link href="/preferences" className="settings-tab-link">Display Preferences</Link>
            {user?.username && (
              <Link href={`/profile/${user.username}`} className="settings-tab-link">View Public Profile</Link>
            )}
          </aside>

          {/* TAB 1: PROFILE & CREDENTIALS */}
          {activeTab === 'profile' && (
            <section className="card" style={{ padding: 'var(--space-8)' }}>
              <h1 className="title-page" style={{ fontSize: '1.45rem', marginBottom: 'var(--space-6)' }}>
                Profile &amp; Visibility Settings
              </h1>

              {/* Avatar & URL Control */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-5)', marginBottom: 'var(--space-6)', paddingBottom: 'var(--space-5)', borderBottom: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
                <img
                  style={{ width: '4.5rem', height: '4.5rem', borderRadius: '999px', objectFit: 'cover', border: '2px solid var(--border-subtle)' }}
                  src={avatarUrl || DEFAULT_AVATAR}
                  alt={user?.name || 'User Profile'}
                />
                <div style={{ flex: 1, minWidth: '220px', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                  <label className="form-label" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600 }}>
                    Avatar Image URL (https://)
                  </label>
                  <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                      type="url"
                      value={avatarUrl}
                      onChange={(e) => setAvatarUrl(e.target.value)}
                      placeholder="https://example.com/avatar.jpg"
                      className="form-input"
                      style={{ flex: 1, minWidth: '180px' }}
                    />
                    <button type="button" onClick={handleRemoveAvatar} className="btn btn-ghost btn-sm" style={{ color: 'var(--accent-rose)' }}>
                      Remove
                    </button>
                  </div>
                </div>
              </div>

              {profileError && (
                <div
                  role="alert"
                  style={{
                    backgroundColor: 'rgba(225, 29, 72, 0.1)',
                    border: '1px solid rgba(225, 29, 72, 0.25)',
                    color: 'var(--accent-rose)',
                    padding: '0.65rem 0.85rem',
                    borderRadius: 'var(--radius-md)',
                    fontSize: '0.85rem',
                    marginBottom: 'var(--space-4)',
                  }}
                >
                  {profileError}
                </div>
              )}

              <form onSubmit={handleSubmitProfile}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
                  <div className="form-group">
                    <label className="form-label" style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.35rem' }}>Full Name</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="form-input"
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label" style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.35rem' }}>Handle (read-only)</label>
                    <input
                      type="text"
                      value={user?.username || ''}
                      readOnly
                      className="form-input"
                      style={{ opacity: 0.75, cursor: 'not-allowed' }}
                    />
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: 'var(--space-4)' }}>
                  <label className="form-label" style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.35rem' }}>Email Address (read-only)</label>
                  <input
                    type="email"
                    value={user?.email || ''}
                    readOnly
                    className="form-input"
                    style={{ opacity: 0.75, cursor: 'not-allowed' }}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 'var(--space-6)' }}>
                  <label className="form-label" style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.35rem' }}>Bio (Friendly introduction)</label>
                  <textarea
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="form-input"
                    rows={3}
                    style={{ resize: 'vertical' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)', alignItems: 'center' }}>
                  {isSaved && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', color: 'var(--status-emerald)', fontWeight: 600, fontSize: '0.85rem' }}>
                      ✓ Settings updated successfully
                    </span>
                  )}
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="btn btn-primary btn-sm"
                    style={{ borderRadius: 'var(--radius-full)' }}
                  >
                    {savingProfile ? 'Saving...' : 'Save Profile Changes'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* TAB 2: ACTIVE DEVICES & SESSIONS */}
          {activeTab === 'sessions' && (
            <section className="card" style={{ padding: 'var(--space-8)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-6)', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
                <div>
                  <h1 className="title-page" style={{ fontSize: '1.45rem', margin: 0 }}>
                    Active Devices &amp; Security Sessions
                  </h1>
                  <p className="text-secondary" style={{ fontSize: '0.875rem', marginTop: '0.25rem' }}>
                    Monitor authorized devices and revoke stale refresh token sessions.
                  </p>
                </div>
                {sessions.filter(s => !s.isCurrent).length > 0 && (
                  <button
                    type="button"
                    onClick={handleRevokeOthers}
                    className="btn btn-secondary btn-sm"
                    style={{ borderRadius: 'var(--radius-full)', color: 'var(--accent-rose)' }}
                  >
                    Log Out All Other Devices
                  </button>
                )}
              </div>

              {sessionsMsg && (
                <div style={{ backgroundColor: 'rgba(16, 185, 129, 0.1)', color: 'var(--status-emerald)', padding: '0.65rem 0.85rem', borderRadius: 'var(--radius-md)', fontSize: '0.85rem', marginBottom: 'var(--space-4)' }}>
                  ✓ {sessionsMsg}
                </div>
              )}

              {sessionsError && (
                <div role="alert" style={{ backgroundColor: 'rgba(225, 29, 72, 0.1)', color: 'var(--accent-rose)', padding: '0.65rem 0.85rem', borderRadius: 'var(--radius-md)', fontSize: '0.85rem', marginBottom: 'var(--space-4)' }}>
                  {sessionsError}
                </div>
              )}

              {loadingSessions ? (
                <div style={{ textAlign: 'center', padding: 'var(--space-8)', color: 'var(--text-muted)' }}>
                  Inspecting active device sessions...
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                  {sessions.map(session => (
                    <div
                      key={session.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: 'var(--space-4)',
                        backgroundColor: session.isCurrent ? 'var(--bg-subtle)' : 'var(--bg-card)',
                        border: `1px solid ${session.isCurrent ? 'var(--brand-terracotta)' : 'var(--border-subtle)'}`,
                        borderRadius: 'var(--radius-lg)',
                        flexWrap: 'wrap',
                        gap: 'var(--space-3)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                        <span
                          style={{
                            width: '2.5rem',
                            height: '2.5rem',
                            borderRadius: 'var(--radius-md)',
                            backgroundColor: 'var(--bg-subtle)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: session.isCurrent ? 'var(--brand-terracotta)' : 'var(--text-muted)'
                          }}
                        >
                          {session.deviceType === 'mobile' ? (
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" style={{ width: '1.25rem', height: '1.25rem' }}>
                              <rect width="14" height="20" x="5" y="2" rx="2" ry="2" />
                              <path d="M12 18h.01" />
                            </svg>
                          ) : (
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" style={{ width: '1.25rem', height: '1.25rem' }}>
                              <rect width="20" height="14" x="2" y="3" rx="2" />
                              <line x1="8" y1="21" x2="16" y2="21" />
                              <line x1="12" y1="17" x2="12" y2="21" />
                            </svg>
                          )}
                        </span>

                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 700, fontSize: '0.925rem', color: 'var(--text-main)' }}>
                              {session.browser} on {session.os}
                            </span>
                            {session.isCurrent && (
                              <span className="badge badge-dev" style={{ fontSize: '0.675rem' }}>
                                This Device (Current)
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '0.775rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: '0.15rem' }}>
                            IP: {session.ipAddress} • {session.lastActiveAt}
                          </div>
                        </div>
                      </div>

                      {!session.isCurrent && (
                        <button
                          type="button"
                          onClick={() => handleRevokeSingle(session.id)}
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: '0.75rem', padding: '0.25rem 0.65rem', borderRadius: 'var(--radius-full)', color: 'var(--accent-rose)' }}
                        >
                          Revoke Session
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

        </div>

      </div>
    </main>
  );
}
