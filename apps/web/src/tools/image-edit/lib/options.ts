/** Pure glue for the web image editor (the maths is in @everything/media/image/edit). */
import type { ImageFormat } from '@everything/media/image/convert';
import {
  ASPECT_OPTIONS,
  aspectRatio,
  keepAspect,
  parseDimension,
  type AspectOption,
  type CropRect,
} from '@everything/media/image/edit';

import { stem } from '../../../lib/imageFiles';

/** The app's crop presets plus "Free" (drag any box), which the web adds. */
export type CropMode = 'free' | AspectOption;

export const CROP_OPTIONS: readonly { value: CropMode; label: string }[] = [
  { value: 'free', label: 'Free' },
  ...ASPECT_OPTIONS,
];

/** Width / height to lock the crop box to (undefined: free or the whole image). */
export const cropRatio = (mode: CropMode) => (mode === 'free' ? undefined : aspectRatio(mode));

/** Like the app: PNG stays PNG (keeps transparency), everything else is saved as JPEG. */
export function editFormat(mimeType: string): ImageFormat {
  return mimeType === 'image/png' ? 'png' : 'jpeg';
}

export function editedName(name: string, format: ImageFormat): string {
  return `${stem(name)}-edited.${format === 'png' ? 'png' : 'jpg'}`;
}

export type ResizeState = { on: boolean; width: string; height: string; lock: boolean };

/** Final pixel size: the crop, or the typed size when resizing. Null while a field is invalid. */
export function outputSize(
  crop: CropRect,
  resize: ResizeState,
): { width: number; height: number } | null {
  if (!resize.on) return { width: crop.width, height: crop.height };
  const width = parseDimension(resize.width);
  const height = parseDimension(resize.height);
  return width && height ? { width, height } : null;
}

/** Fields after typing `value` into one side; with the lock on, the other side follows the crop. */
export function typeDimension(
  resize: ResizeState,
  crop: CropRect,
  side: 'width' | 'height',
  value: string,
): ResizeState {
  const next = { ...resize, [side]: value };
  const n = parseDimension(value);
  if (!resize.lock || n === null) return next;
  const size = keepAspect(crop.width, crop.height, side, n);
  return { ...next, width: String(size.width), height: String(size.height) };
}
