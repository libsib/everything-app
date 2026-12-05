import { useEffect, useState } from 'react';

import { browserStore } from './storage';

export type WebThemeMode = 'system' | 'light' | 'dark';

const THEME_KEY = 'everything.web.theme';
const THEME_EVENT = 'everything:web-theme';

function isThemeMode(value: unknown): value is WebThemeMode {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function getThemeMode(): WebThemeMode {
  try {
    const raw = browserStore()?.getItem(THEME_KEY);
    return isThemeMode(raw) ? raw : 'system';
  } catch {
    return 'system';
  }
}

export function resolveDark(mode: WebThemeMode): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function applyThemeToDocument(mode: WebThemeMode): void {
  if (typeof document === 'undefined') return;
  const dark = resolveDark(mode);
  const root = document.documentElement;
  root.classList.toggle('dark', dark);
  root.style.colorScheme = dark ? 'dark' : 'light';
}

export function setThemeMode(mode: WebThemeMode): void {
  try {
    browserStore()?.setItem(THEME_KEY, mode);
  } catch {
    // Ignore storage errors in private browsing.
  }
  applyThemeToDocument(mode);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(THEME_EVENT));
  }
}

export function useThemeMode(): [WebThemeMode, (mode: WebThemeMode) => void] {
  const [mode, setMode] = useState<WebThemeMode>(getThemeMode);

  useEffect(() => {
    applyThemeToDocument(mode);
  }, [mode]);

  useEffect(() => {
    const sync = () => setMode(getThemeMode());
    const media =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    const onMedia = () => {
      if (getThemeMode() === 'system') applyThemeToDocument('system');
    };
    window.addEventListener(THEME_EVENT, sync);
    window.addEventListener('storage', sync);
    media?.addEventListener('change', onMedia);
    return () => {
      window.removeEventListener(THEME_EVENT, sync);
      window.removeEventListener('storage', sync);
      media?.removeEventListener('change', onMedia);
    };
  }, []);

  return [mode, setThemeMode];
}
