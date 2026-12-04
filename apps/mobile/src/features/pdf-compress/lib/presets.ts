export type CompressLevel = 'strong' | 'balanced' | 'light';

export type Level = { maxEdge: number; quality: number };

/** maxEdge: longest image edge in px. quality: JPEG quality 0..1. */
export const LEVELS: Record<CompressLevel, Level> = {
  strong: { maxEdge: 1200, quality: 0.5 },
  balanced: { maxEdge: 1600, quality: 0.65 },
  light: { maxEdge: 2200, quality: 0.8 },
};

export const LEVEL_OPTIONS = [
  { value: 'strong', label: 'Strong', hint: 'Smallest file' },
  { value: 'balanced', label: 'Balanced', hint: 'Recommended' },
  { value: 'light', label: 'Light', hint: 'Best quality' },
] as const satisfies readonly { value: CompressLevel; label: string; hint: string }[];
