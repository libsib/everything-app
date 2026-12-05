/**
 * Options and maths for the "Compress image" tool (no encoder here — the apps encode with
 * the browser canvas / expo-image-manipulator): quality presets and slider range, the output
 * format for "keep format", names, and the "no gain → keep the original" rule.
 */
import { IMAGE_FORMAT_EXT, IMAGE_FORMAT_MIME, type ImageFormat } from './convert';

export { MAX_EDGE_OPTIONS, maxEdgePx, type MaxEdgeOption } from './convert';

/** Quality in whole percent, as the slider shows it. */
export const MIN_QUALITY_PCT = 10;
export const MAX_QUALITY_PCT = 95;
export const QUALITY_STEP_PCT = 5;

export type CompressPresetId = 'small' | 'balanced' | 'high';

export const COMPRESS_PRESETS = [
  { value: 'small', label: 'Small', hint: '50%', pct: 50 },
  { value: 'balanced', label: 'Balanced', hint: '72%', pct: 72 },
  { value: 'high', label: 'High', hint: '88%', pct: 88 },
] as const satisfies readonly {
  value: CompressPresetId;
  label: string;
  hint: string;
  pct: number;
}[];

export const DEFAULT_QUALITY_PCT = 72;

/** Clamps and rounds a slider value to MIN..MAX_QUALITY_PCT. */
export function clampQualityPct(pct: number): number {
  if (!Number.isFinite(pct)) return DEFAULT_QUALITY_PCT;
  return Math.min(MAX_QUALITY_PCT, Math.max(MIN_QUALITY_PCT, Math.round(pct)));
}

/** Encoder quality 0..1 for a slider value. */
export function qualityFromPct(pct: number): number {
  return clampQualityPct(pct) / 100;
}

/** The preset a slider value matches exactly, if any (to highlight its chip). */
export function presetForPct(pct: number): CompressPresetId | null {
  return COMPRESS_PRESETS.find((p) => p.pct === pct)?.value ?? null;
}

/** Next slider value one step up (+1) or down (−1), for the app's step buttons. */
export function stepQualityPct(pct: number, dir: 1 | -1): number {
  return clampQualityPct(pct + dir * QUALITY_STEP_PCT);
}

/** What to save as: the input's own format when it can be re-encoded, or JPEG / WebP. */
export type CompressFormat = 'keep' | 'jpeg' | 'webp';

export const COMPRESS_FORMAT_OPTIONS = [
  { value: 'keep', label: 'Keep format', hint: 'Same type' },
  { value: 'jpeg', label: 'JPEG', hint: 'Smallest, everywhere' },
  { value: 'webp', label: 'WebP', hint: 'Smaller, modern' },
] as const satisfies readonly { value: CompressFormat; label: string; hint: string }[];

/** The source format from a MIME type, falling back to the file extension. */
export function sourceFormat(name: string, mime?: string): ImageFormat | 'other' {
  const m = (mime ?? '').toLowerCase();
  if (m === 'image/jpeg' || m === 'image/jpg') return 'jpeg';
  if (m === 'image/png') return 'png';
  if (m === 'image/webp') return 'webp';
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
  if (ext === 'jpg' || ext === 'jpeg' || ext === 'jfif') return 'jpeg';
  if (ext === 'png') return 'png';
  if (ext === 'webp') return 'webp';
  return 'other';
}

/**
 * The format to encode. "Keep" keeps JPEG, PNG and WebP; anything else (HEIC, GIF, AVIF,
 * BMP…) becomes JPEG. WebP falls back to JPEG where the platform can't encode it.
 */
export function compressFormat(
  choice: CompressFormat,
  source: ImageFormat | 'other',
  canWebp: boolean,
): ImageFormat {
  const wanted: ImageFormat = choice === 'keep' ? (source === 'other' ? 'jpeg' : source) : choice;
  return wanted === 'webp' && !canWebp ? 'jpeg' : wanted;
}

/** PNG is lossless: the quality setting doesn't apply (only resizing shrinks it). */
export function qualityApplies(format: ImageFormat): boolean {
  return format !== 'png';
}

export function formatMime(format: ImageFormat): string {
  return IMAGE_FORMAT_MIME[format];
}

/** "IMG_1.HEIC" + jpeg → "IMG_1-compressed.jpg". */
export function compressedName(name: string, format: ImageFormat): string {
  const dot = name.lastIndexOf('.');
  const stem = (dot > 0 ? name.slice(0, dot) : name) || 'image';
  return `${stem}-compressed${IMAGE_FORMAT_EXT[format]}`;
}

export type CompressOutcome = {
  /** True when the re-encoded file wasn't smaller, so the original is handed back. */
  keptOriginal: boolean;
  /** Bytes of the file the user gets. */
  finalBytes: number;
  /** Whole percent saved vs the original (0 when the original is kept). */
  savedPct: number;
};

/**
 * Compressing can make a file bigger (an already-optimised JPEG, a PNG re-saved as PNG…).
 * Then the original is kept. A change of format or size counts as a gain only if it is
 * also smaller.
 */
export function compressOutcome(originalBytes: number, encodedBytes: number): CompressOutcome {
  if (!(originalBytes > 0) || encodedBytes < originalBytes) {
    const savedPct =
      originalBytes > 0 ? Math.max(0, Math.round((1 - encodedBytes / originalBytes) * 100)) : 0;
    return { keptOriginal: false, finalBytes: encodedBytes, savedPct };
  }
  return { keptOriginal: true, finalBytes: originalBytes, savedPct: 0 };
}

/** Totals for a batch: bytes before/after (kept originals count as unchanged). */
export function batchTotals(items: readonly { originalBytes: number; finalBytes: number }[]): {
  before: number;
  after: number;
  savedPct: number;
} {
  const before = items.reduce((n, i) => n + i.originalBytes, 0);
  const after = items.reduce((n, i) => n + i.finalBytes, 0);
  const savedPct = before > 0 ? Math.max(0, Math.round((1 - after / before) * 100)) : 0;
  return { before, after, savedPct };
}
