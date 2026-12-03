/** Pure preset definitions and crop geometry — no native imports. */

export type PresetMode = 'dimension' | 'kb';

export const MODE_OPTIONS = [
  { value: 'dimension', label: 'Presets', hint: 'Passport, DP, HD' },
  { value: 'kb', label: 'Exact KB', hint: 'Target file size' },
] as const satisfies readonly { value: PresetMode; label: string; hint: string }[];

export type DimensionPresetId = 'passport' | 'visa' | 'whatsapp' | 'instagram' | 'full-hd';

export type DimensionPreset = {
  id: DimensionPresetId;
  label: string;
  sizeLabel: string;
  width?: number;
  height?: number;
  maxEdge?: number;
};

export const DIMENSION_PRESETS: readonly DimensionPreset[] = [
  { id: 'passport', label: 'Passport', sizeLabel: '600×600', width: 600, height: 600 },
  { id: 'visa', label: 'Visa / ID', sizeLabel: '600×750', width: 600, height: 750 },
  { id: 'whatsapp', label: 'WhatsApp DP', sizeLabel: '640×640', width: 640, height: 640 },
  { id: 'instagram', label: 'Instagram', sizeLabel: '1080×1350', width: 1080, height: 1350 },
  { id: 'full-hd', label: 'Full HD', sizeLabel: '1920px', maxEdge: 1920 },
];

export type KbTargetOption = '20' | '50' | '100' | '200' | 'custom';

export const KB_TARGET_OPTIONS: readonly {
  value: KbTargetOption;
  label: string;
  kb?: number;
}[] = [
  { value: '20', label: 'Under 20 KB', kb: 20 },
  { value: '50', label: 'Under 50 KB', kb: 50 },
  { value: '100', label: 'Under 100 KB', kb: 100 },
  { value: '200', label: 'Under 200 KB', kb: 200 },
  { value: 'custom', label: 'Custom KB' },
];

export type CropRect = { originX: number; originY: number; width: number; height: number };

/** Largest centered rectangle inside `srcWidth × srcHeight` matching `targetWidth / targetHeight`. */
export function centeredCropRect(
  srcWidth: number,
  srcHeight: number,
  targetWidth: number,
  targetHeight: number,
): CropRect {
  if (srcWidth <= 0 || srcHeight <= 0 || targetWidth <= 0 || targetHeight <= 0) {
    return { originX: 0, originY: 0, width: Math.max(1, srcWidth), height: Math.max(1, srcHeight) };
  }
  const targetRatio = targetWidth / targetHeight;
  let width = srcWidth;
  let height = srcHeight;
  if (srcWidth / srcHeight > targetRatio) {
    width = Math.min(srcWidth, Math.max(1, Math.round(srcHeight * targetRatio)));
  } else {
    height = Math.min(srcHeight, Math.max(1, Math.round(srcWidth / targetRatio)));
  }
  return {
    originX: Math.floor((srcWidth - width) / 2),
    originY: Math.floor((srcHeight - height) / 2),
    width,
    height,
  };
}

/** Parses a positive custom KB target string; returns null when empty or invalid. */
export function parseCustomKb(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 1) return null;
  return value;
}
