import { Platform, useColorScheme, type ViewStyle } from 'react-native';

import { useThemeModeOverride } from '../prefs';
import type { ToolCategory } from '../types/tool';

const light = {
  isDark: false,
  bg: '#F4F6FA',
  card: '#FFFFFF',
  surface: '#EAEEF5',
  text: '#0F172A',
  muted: '#56657A',
  border: '#E2E8F0',
  accent: '#2563EB',
  accentSoft: 'rgba(37, 99, 235, 0.10)',
  accentText: '#FFFFFF',
  danger: '#DC2626',
  dangerSoft: 'rgba(220, 38, 38, 0.10)',
  success: '#16A34A',
  successSoft: 'rgba(22, 163, 74, 0.11)',
};

const dark: typeof light = {
  isDark: true,
  bg: '#090C12',
  card: '#131822',
  surface: '#1C2331',
  text: '#F8FAFC',
  muted: '#94A3B8',
  border: '#232C3B',
  accent: '#3B82F6',
  accentSoft: 'rgba(59, 130, 246, 0.16)',
  accentText: '#FFFFFF',
  danger: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.14)',
  success: '#4ADE80',
  successSoft: 'rgba(74, 222, 128, 0.14)',
};

export type Theme = typeof light;
export type CategoryTone = { fg: string; bg: string };

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 20, full: 999 } as const;

export function useTheme(): Theme {
  const systemScheme = useColorScheme();
  const mode = useThemeModeOverride();
  const isDark = mode === 'dark' ? true : mode === 'light' ? false : systemScheme === 'dark';
  return isDark ? dark : light;
}

/** Semantic accent pair for each media category badge. */
export function categoryTone(t: Theme, category: ToolCategory): CategoryTone {
  switch (category) {
    case 'general':
      return t.isDark
        ? { fg: '#60A5FA', bg: 'rgba(96, 165, 250, 0.15)' }
        : { fg: '#1D4ED8', bg: 'rgba(29, 78, 216, 0.10)' };
    case 'docs':
      return t.isDark
        ? { fg: '#38BDF8', bg: 'rgba(56, 189, 248, 0.15)' }
        : { fg: '#0369A1', bg: 'rgba(3, 105, 161, 0.10)' };
    case 'pdf':
      return t.isDark
        ? { fg: '#FB7185', bg: 'rgba(251, 113, 133, 0.15)' }
        : { fg: '#BE123C', bg: 'rgba(190, 18, 60, 0.10)' };
    case 'video':
      return t.isDark
        ? { fg: '#818CF8', bg: 'rgba(129, 140, 248, 0.16)' }
        : { fg: '#4F46E5', bg: 'rgba(79, 70, 229, 0.10)' };
    case 'image':
      return t.isDark
        ? { fg: '#2DD4BF', bg: 'rgba(45, 212, 191, 0.15)' }
        : { fg: '#0F766E', bg: 'rgba(15, 118, 110, 0.10)' };
    case 'audio':
      return t.isDark
        ? { fg: '#FBBF24', bg: 'rgba(251, 191, 36, 0.15)' }
        : { fg: '#92400E', bg: 'rgba(217, 119, 6, 0.11)' };
  }
}

/** Soft cross-platform elevation for cards and floating pills. */
export function cardShadow(t: Theme): ViewStyle {
  if (t.isDark) return {};
  return Platform.select<ViewStyle>({
    ios: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
    },
    android: { elevation: 1 },
    default: {},
  });
}
