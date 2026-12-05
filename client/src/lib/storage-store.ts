'use client';

import { useSyncExternalStore } from 'react';

const LOCAL_STORAGE_EVENT = 'devlogs:local-storage';

function subscribe(callback: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  const onCustom = () => callback();
  const onStorage = () => callback();
  window.addEventListener(LOCAL_STORAGE_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(LOCAL_STORAGE_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

export function useLocalStorageValue(key: string, fallback: string = ''): string {
  return useSyncExternalStore(
    subscribe,
    () => {
      try {
        return window.localStorage.getItem(key) ?? fallback;
      } catch {
        return fallback;
      }
    },
    () => fallback
  );
}

export function setLocalStorageValue(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
    window.dispatchEvent(new Event(LOCAL_STORAGE_EVENT));
  } catch {}
}

const emptySubscribe = () => () => {};

export function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

