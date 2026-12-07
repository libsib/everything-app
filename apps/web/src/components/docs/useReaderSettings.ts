import { useCallback, useState } from 'react';

import { browserStore } from '../../lib/storage';

export type ReaderTheme = 'light' | 'dark' | 'sepia';
export type ReaderSettings = { fontSize: number; theme: ReaderTheme };

/** Text sizes in px, from small to large. */
export const FONT_SIZES = [14, 16, 18, 21, 24] as const;

const KEY = 'everything.web.reader';
const DEFAULTS: ReaderSettings = { fontSize: 1, theme: 'light' };

function read(): ReaderSettings {
  try {
    const raw = JSON.parse(browserStore()?.getItem(KEY) ?? '{}') as Partial<ReaderSettings>;
    return {
      fontSize:
        typeof raw.fontSize === 'number' && FONT_SIZES[raw.fontSize] !== undefined
          ? raw.fontSize
          : DEFAULTS.fontSize,
      theme: raw.theme === 'dark' || raw.theme === 'sepia' ? raw.theme : 'light',
    };
  } catch {
    return DEFAULTS;
  }
}

/** Text size (an index into FONT_SIZES) and theme of the readers, saved on this device. */
export function useReaderSettings() {
  const [settings, setSettings] = useState(read);
  const update = useCallback((change: Partial<ReaderSettings>) => {
    setSettings((s) => {
      const next = { ...s, ...change };
      try {
        browserStore()?.setItem(KEY, JSON.stringify(next));
      } catch {
        // Not saved (storage full or blocked); it still applies now.
      }
      return next;
    });
  }, []);
  return [settings, update] as const;
}

/** Classes of the reading surface for each theme. */
export const THEME_CLASS: Record<ReaderTheme, string> = {
  light: 'bg-white text-zinc-900',
  dark: 'bg-zinc-900 text-zinc-100',
  sepia: 'bg-[#f4ecd8] text-[#5b4636]',
};
