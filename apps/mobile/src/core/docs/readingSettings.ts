import { File, Paths } from 'expo-file-system';
import { useCallback, useState } from 'react';

import { useTheme } from '../ui/theme';

export type ReadingThemeName = 'light' | 'dark' | 'sepia';
export type ReadingSettings = { fontStep: number; theme?: ReadingThemeName };

/** Body text sizes the reader steps through. */
export const FONT_STEPS = [14, 16, 18, 21, 24] as const;
const DEFAULT: ReadingSettings = { fontStep: 2 };

export type ReadingTheme = { bg: string; text: string; muted: string; rule: string; code: string };

export const READING_THEMES: Record<ReadingThemeName, ReadingTheme> = {
  light: { bg: '#FFFFFF', text: '#1F2937', muted: '#6B7280', rule: '#E5E7EB', code: '#F3F4F6' },
  dark: { bg: '#111418', text: '#E5E7EB', muted: '#9CA3AF', rule: '#2A313C', code: '#1C2129' },
  sepia: { bg: '#F6EEDC', text: '#433422', muted: '#7A6A55', rule: '#E2D5BA', code: '#EDE3CC' },
};

const settingsFile = () => new File(Paths.document, 'reading-settings.json');

let cached: ReadingSettings | null = null;

function read(): ReadingSettings {
  if (cached) return cached;
  try {
    const file = settingsFile();
    const raw = file.exists ? JSON.parse(file.textSync()) : {};
    const fontStep = Number.isInteger(raw.fontStep)
      ? Math.min(Math.max(raw.fontStep, 0), FONT_STEPS.length - 1)
      : DEFAULT.fontStep;
    const theme = ['light', 'dark', 'sepia'].includes(raw.theme) ? raw.theme : undefined;
    cached = { fontStep, theme };
  } catch {
    cached = { ...DEFAULT };
  }
  return cached;
}

/** Font size and reading theme, shared by the document viewers and kept on the device. */
export function useReadingSettings() {
  const app = useTheme();
  const [settings, setSettings] = useState<ReadingSettings>(read);

  const update = useCallback(
    (patch: Partial<ReadingSettings>) => {
      const next = { ...settings, ...patch };
      cached = next;
      setSettings(next);
      settingsFile()
        .write(JSON.stringify(next))
        .catch(() => undefined);
    },
    [settings],
  );

  const themeName: ReadingThemeName = settings.theme ?? (app.isDark ? 'dark' : 'light');
  return {
    fontSize: FONT_STEPS[settings.fontStep],
    fontStep: settings.fontStep,
    themeName,
    theme: READING_THEMES[themeName],
    update,
  };
}
