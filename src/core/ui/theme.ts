import { useColorScheme } from 'react-native';

const light = {
  bg: '#FAFAFA',
  card: '#FFFFFF',
  text: '#111111',
  muted: '#6B6B6B',
  border: '#E5E5E5',
  accent: '#2563EB',
  accentText: '#FFFFFF',
  danger: '#DC2626',
  success: '#16A34A',
};

const dark: typeof light = {
  bg: '#0B0B0C',
  card: '#161618',
  text: '#F2F2F2',
  muted: '#9A9A9A',
  border: '#2A2A2D',
  accent: '#3B82F6',
  accentText: '#FFFFFF',
  danger: '#F87171',
  success: '#4ADE80',
};

export type Theme = typeof light;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16 } as const;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}
