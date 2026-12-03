/**
 * The ONLY file in src/ that talks to expo-video-thumbnails.
 */
import { getThumbnailAsync } from 'expo-video-thumbnails';

import { baseName, copyToOutput, deleteFile, transformImage, type OutputFile } from '@/core/media';

export type FrameFormat = 'jpeg' | 'png';

export type GrabbedFrame = {
  file: OutputFile;
  format: FrameFormat;
  timeMs: number;
  width: number;
  height: number;
};

const JPEG_QUALITY = 0.95;

/** Extracts the full-resolution frame at `timeMs` and saves it as JPEG or PNG. */
export async function grabFrame(
  inputUri: string,
  inputName: string,
  timeMs: number,
  format: FrameFormat,
): Promise<GrabbedFrame> {
  const time = Math.max(0, Math.round(timeMs));
  const name = `${baseName(inputName)}-frame-${time}ms.${format === 'png' ? 'png' : 'jpg'}`;

  // For PNG, grab at max quality so the lossless re-encode starts from the cleanest pixels.
  const thumb = await getThumbnailAsync(inputUri, {
    time,
    quality: format === 'png' ? 1 : JPEG_QUALITY,
  });

  let sourceUri = thumb.uri;
  let width = thumb.width;
  let height = thumb.height;
  try {
    if (format === 'png') {
      const png = await transformImage(thumb.uri, { width, height, format: 'png', quality: 1 });
      sourceUri = png.uri;
      width = png.width;
      height = png.height;
    }
    const file = await copyToOutput(sourceUri, name);
    return { file, format, timeMs: time, width, height };
  } finally {
    deleteFile(thumb.uri);
    if (sourceUri !== thumb.uri) deleteFile(sourceUri);
  }
}
