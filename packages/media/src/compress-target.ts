export type TargetKind = 'image' | 'pdf' | 'video';

export type SizeUnit = 'KB' | 'MB';

export type TargetPreset = {
  label: string;
  value: string;
  unit: SizeUnit;
  bytes: number;
};

export const UNIT_OPTIONS: readonly { value: SizeUnit; label: string }[] = [
  { value: 'KB', label: 'KB' },
  { value: 'MB', label: 'MB' },
];

export const TARGET_PRESETS: readonly TargetPreset[] = [
  { label: '100 KB', value: '100', unit: 'KB', bytes: 100 * 1024 },
  { label: '500 KB', value: '500', unit: 'KB', bytes: 500 * 1024 },
  { label: '2 MB', value: '2', unit: 'MB', bytes: 2 * 1024 * 1024 },
  { label: '10 MB', value: '10', unit: 'MB', bytes: 10 * 1024 * 1024 },
  { label: '25 MB', value: '25', unit: 'MB', bytes: 25 * 1024 * 1024 },
];

export const KIND_LABEL: Record<TargetKind, string> = {
  video: 'Video',
  pdf: 'PDF',
  image: 'Image',
};

const EXT_KIND: Record<string, TargetKind> = {
  pdf: 'pdf',
  mp4: 'video',
  mov: 'video',
  m4v: 'video',
  mkv: 'video',
  webm: 'video',
  '3gp': 'video',
  avi: 'video',
  jpg: 'image',
  jpeg: 'image',
  png: 'image',
  webp: 'image',
  heic: 'image',
  heif: 'image',
  gif: 'image',
  bmp: 'image',
};

/** Detects whether a file is an image, PDF, or video from its MIME type or extension. */
export function detectTargetKind(name: string, mimeType?: string | null): TargetKind | null {
  const mime = (mimeType ?? '').toLowerCase();
  if (mime === 'application/pdf') return 'pdf';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('image/')) return 'image';
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? (EXT_KIND[name.slice(dot + 1).toLowerCase()] ?? null) : null;
}

/** Parses a custom numeric size + unit into bytes, or null when invalid / non-positive. */
export function parseTargetBytes(rawValue: string, unit: SizeUnit): number | null {
  const normalized = rawValue.trim().replace(',', '.');
  if (!normalized || !/^\d+(\.\d+)?$/.test(normalized)) return null;
  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0) return null;
  const multiplier = unit === 'MB' ? 1024 * 1024 : 1024;
  const bytes = Math.round(num * multiplier);
  return bytes > 0 ? bytes : null;
}

/**
 * Passes for "compress this PDF under N": each re-encodes the PDF's JPEG photos at a smaller
 * long edge and lower quality than the last, until one fits.
 */
export const PDF_TARGET_PASSES: readonly { maxEdge: number; quality: number }[] = [
  { maxEdge: 1800, quality: 0.72 },
  { maxEdge: 1400, quality: 0.55 },
  { maxEdge: 1000, quality: 0.4 },
  { maxEdge: 720, quality: 0.28 },
  { maxEdge: 480, quality: 0.18 },
];
