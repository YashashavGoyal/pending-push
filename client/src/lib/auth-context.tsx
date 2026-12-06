'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { refreshSession, logoutSession } from './api';

export interface User {
  id?: string;
  name: string;
  username: string;
  email: string;
  role: 'author' | 'admin' | 'user';
  avatar?: string;
  avatarUrl?: string | null;
  bio?: string | null;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (token: string, user: User) => void;
  logout: () => void;
  isAuthenticated: boolean;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  token: null,
  login: () => {},
  logout: () => {},
  isAuthenticated: false,
  isLoading: true,
});

function normalizeUserIdentity(u: User): User {
  return {
    ...u,
    avatar: u.avatar || u.avatarUrl || undefined,
  };
}

function clearStoredAuth() {
  try {
    localStorage.removeItem('token');
    localStorage.removeItem('user_data');
    localStorage.removeItem('user_role');
    localStorage.removeItem('pp_session_hint');
  } catch {}
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const login = useCallback((newToken: string, newUser: User) => {
    const normalizedUser = normalizeUserIdentity(newUser);
    setToken(newToken);
    setUser(normalizedUser);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('token', newToken);
        localStorage.setItem('user_data', JSON.stringify(normalizedUser));
        localStorage.setItem('user_role', normalizedUser.role);
        localStorage.setItem('pp_session_hint', '1');
      } catch {}
    }
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    if (typeof window !== 'undefined') {
      clearStoredAuth();
      logoutSession().catch(() => {});
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function hydrateAuth() {
      try {
        const storedToken = localStorage.getItem('token');
        const storedUserRaw = localStorage.getItem('user_data');
        const sessionHint = localStorage.getItem('pp_session_hint') === '1';

        if (storedToken && storedUserRaw) {
          const parsedUser = normalizeUserIdentity(JSON.parse(storedUserRaw));
          if (active) {
            setToken(storedToken);
            setUser(parsedUser);
          }

          // Check JWT expiry and proactively refresh using HttpOnly cookie if expired or near expiry
          try {
            const payloadPart = storedToken.split('.')[1];
            if (payloadPart) {
              const decoded = JSON.parse(atob(payloadPart.replace(/-/g, '+').replace(/_/g, '/')));
              const expiresMs = (decoded.exp || 0) * 1000;
              if (expiresMs && Date.now() >= expiresMs - 60_000) {
                const refreshed = await refreshSession();
                if (active && refreshed.success && refreshed.token && refreshed.user) {
                  login(refreshed.token, refreshed.user);
                } else if (active && Date.now() >= expiresMs) {
                  clearStoredAuth();
                  setToken(null);
                  setUser(null);
                }
              }
            }
          } catch {
            // Keep session if JWT decode check fails silently
          }
        } else if (sessionHint) {
          // Access token missing in storage but HttpOnly refresh cookie may still be valid
          const refreshed = await refreshSession();
          if (active && refreshed.success && refreshed.token && refreshed.user) {
            login(refreshed.token, refreshed.user);
          } else {
            clearStoredAuth();
          }
        } else {
          clearStoredAuth();
          if (active) {
            setToken(null);
            setUser(null);
          }
        }
      } catch {
        // Clear corrupted storage entries
        clearStoredAuth();
        if (active) {
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    hydrateAuth();

    return () => {
      active = false;
    };
  }, [login]);

  // Synchronize AuthContext when authorizedFetch rotates or expires the session
  useEffect(() => {
    const onRefreshed = (e: Event) => {
      const detail = (e as CustomEvent<{ token?: string; user?: User }>).detail;
      if (detail?.token && detail?.user) {
        setToken(detail.token);
        setUser(normalizeUserIdentity(detail.user));
      } else if (detail?.token) {
        setToken(detail.token);
      }
    };
    const onExpired = () => {
      clearStoredAuth();
      setToken(null);
      setUser(null);
    };

    window.addEventListener('pp:auth-refreshed', onRefreshed);
    window.addEventListener('pp:auth-expired', onExpired);
    return () => {
      window.removeEventListener('pp:auth-refreshed', onRefreshed);
      window.removeEventListener('pp:auth-expired', onExpired);
    };
  }, []);

  // Proactive background refresh every 12 minutes while authenticated
  useEffect(() => {
    if (!token) return;

    const interval = setInterval(async () => {
      const refreshed = await refreshSession();
      if (refreshed.success && refreshed.token && refreshed.user) {
        login(refreshed.token, refreshed.user);
      }
    }, 12 * 60 * 1000);

    return () => clearInterval(interval);
  }, [token, login]);

  return (
    <AuthContext.Provider value={{ user, token, login, logout, isAuthenticated: !!token, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
