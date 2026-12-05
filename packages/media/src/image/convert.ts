/** Options for converting / resizing / compressing photos (the image-convert tool). */

export type ImageFormat = 'jpeg' | 'png' | 'webp';
export type MaxEdgeOption = 'orig' | '2048' | '1080' | '720';
export type QualityOption = 'strong' | 'balanced' | 'high';

export const FORMAT_OPTIONS = [
  { value: 'jpeg', label: 'JPEG', hint: 'Smallest' },
  { value: 'webp', label: 'WebP', hint: 'Modern' },
  { value: 'png', label: 'PNG', hint: 'Lossless' },
] as const satisfies readonly { value: ImageFormat; label: string; hint: string }[];

export const MAX_EDGE_OPTIONS: readonly { value: MaxEdgeOption; label: string; px?: number }[] = [
  { value: 'orig', label: 'Original' },
  { value: '2048', label: '2048px', px: 2048 },
  { value: '1080', label: '1080px', px: 1080 },
  { value: '720', label: '720px', px: 720 },
];

export const QUALITY_OPTIONS = [
  { value: 'strong', label: 'Strong', hint: '60%', q: 0.6 },
  { value: 'balanced', label: 'Balanced', hint: '80%', q: 0.8 },
  { value: 'high', label: 'High', hint: '92%', q: 0.92 },
] as const satisfies readonly { value: QualityOption; label: string; hint: string; q: number }[];

export const IMAGE_FORMAT_EXT: Record<ImageFormat, string> = {
  jpeg: '.jpg',
  png: '.png',
  webp: '.webp',
};

export const IMAGE_FORMAT_MIME: Record<ImageFormat, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/** Long-edge limit in px for an option (undefined = keep the original size). */
export function maxEdgePx(option: MaxEdgeOption): number | undefined {
  return MAX_EDGE_OPTIONS.find((o) => o.value === option)?.px;
}

/** Encoder quality 0..1 for an option. */
export function qualityValue(option: QualityOption): number {
  return QUALITY_OPTIONS.find((o) => o.value === option)?.q ?? 0.8;
}

/** "holiday.photo.HEIC" + webp → "holiday.photo.webp". */
export function convertedName(name: string, format: ImageFormat): string {
  const dot = name.lastIndexOf('.');
  return `${dot > 0 ? name.slice(0, dot) : name}${IMAGE_FORMAT_EXT[format]}`;
}
