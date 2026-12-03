import { FlipType, ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { baseName, copyToOutput, deleteFile, IMAGE_MIME, type OutputFile } from '@/core/media';

import { cropFor, type AspectOption, type Transform } from './geometry';

export type EditResult = { file: OutputFile; mimeType: string; width: number; height: number };

/**
 * Real decoded size. Picker sizes can be pre-EXIF-rotation and shared files arrive as 0×0,
 * so the decoded image is the only reliable source.
 */
export async function readImageSize(uri: string): Promise<{ width: number; height: number }> {
  const image = await ImageManipulator.manipulate(uri).renderAsync();
  try {
    return { width: image.width, height: image.height };
  } finally {
    image.release();
  }
}

/** Rotates, flips, then center-crops on the rotated size and re-encodes (drops EXIF/GPS). */
export async function editImage(
  source: { uri: string; name: string; mimeType: string },
  transform: Transform,
  aspect: AspectOption,
): Promise<EditResult> {
  const decoded = await ImageManipulator.manipulate(source.uri).renderAsync();
  const crop = cropFor(decoded.width, decoded.height, transform, aspect);

  const ctx = ImageManipulator.manipulate(decoded);
  if (transform.rotation) ctx.rotate(transform.rotation);
  if (transform.flipH) ctx.flip(FlipType.Horizontal);
  if (transform.flipV) ctx.flip(FlipType.Vertical);
  ctx.crop(crop);

  let image;
  try {
    image = await ctx.renderAsync();
  } finally {
    decoded.release();
  }

  const format = source.mimeType === 'image/png' ? 'png' : 'jpeg';
  try {
    const saved = await image.saveAsync({
      format: format === 'png' ? SaveFormat.PNG : SaveFormat.JPEG,
      compress: 0.92,
    });
    try {
      const file = await copyToOutput(
        saved.uri,
        `${baseName(source.name)}-edited.${format === 'png' ? 'png' : 'jpg'}`,
      );
      return { file, mimeType: IMAGE_MIME[format], width: saved.width, height: saved.height };
    } finally {
      deleteFile(saved.uri);
    }
  } finally {
    image.release();
  }
}
