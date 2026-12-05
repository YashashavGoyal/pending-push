'use client';

import React, { createContext, useContext, useEffect } from 'react';
import { useLocalStorageValue, setLocalStorageValue, useIsClient } from '@/lib/storage-store';

type Theme = 'light' | 'dark';

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'light',
  toggleTheme: () => {},
});

const THEME_KEY = 'pending-push-theme';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const isClient = useIsClient();
  const storedTheme = useLocalStorageValue(THEME_KEY, '');

  let theme: Theme = 'light';
  if (storedTheme === 'dark' || storedTheme === 'light') {
    theme = storedTheme;
  } else if (isClient && typeof window !== 'undefined') {
    theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setLocalStorageValue(THEME_KEY, next);
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
