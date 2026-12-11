export type CompressLevel = 'strong' | 'balanced' | 'light';

export type Level = { maxEdge: number; quality: number };

/** maxEdge: longest image edge in px. quality: JPEG quality 0..1. */
export const LEVELS: Record<CompressLevel, Level> = {
  strong: { maxEdge: 1000, quality: 0.42 },
  balanced: { maxEdge: 1500, quality: 0.62 },
  light: { maxEdge: 2200, quality: 0.8 },
};

export type RasterLevel = { maxWidth: number; quality: number };

export type RasterizedPageInput = {
  widthPt: number;
  heightPt: number;
  jpeg: Uint8Array;
};

/** Page rasterization ("Flatten pages") settings per level (~100/144/200 DPI on A4). */
export const RASTER_LEVELS: Record<CompressLevel, RasterLevel> = {
  strong: { maxWidth: 850, quality: 0.42 },
  balanced: { maxWidth: 1190, quality: 0.6 },
  light: { maxWidth: 1654, quality: 0.78 },
};

/** Progressive rasterization passes for "compress this PDF under N". */
export const RASTER_TARGET_PASSES: readonly RasterLevel[] = [
  { maxWidth: 1190, quality: 0.55 },
  { maxWidth: 850, quality: 0.4 },
  { maxWidth: 640, quality: 0.28 },
  { maxWidth: 480, quality: 0.2 },
];

export const LEVEL_OPTIONS = [
  { value: 'strong', label: 'Strong', hint: 'Smallest file' },
  { value: 'balanced', label: 'Balanced', hint: 'Recommended' },
  { value: 'light', label: 'Light', hint: 'Best quality' },
] as const satisfies readonly { value: CompressLevel; label: string; hint: string }[];
