import {
  buildFrameArgs,
  FRAME_FORMATS,
  frameName,
  type FrameFormat,
} from '@everything/media/ffmpeg/frame';

import { baseName, mountFiles, outputPath } from '../../../lib/ffmpeg/paths';
import type { PlannedJob } from '../../../lib/ffmpeg/types';

/** Same JPEG quality as the app. */
export const JPEG_QUALITY = 0.95;

/**
 * FFmpeg always writes a lossless PNG here: the mjpeg encoder in the ffmpeg.wasm 0.12.10 core
 * crashes ("Out of bounds memory access"). For JPEG the page re-encodes that PNG with the
 * browser's own encoder (`pngToJpeg`). `name`/`mime` are those of the requested format.
 */
export function planFrame(file: File, timeMs: number, format: FrameFormat): PlannedJob {
  const { inputs, paths } = mountFiles([file]);
  const output = outputPath(FRAME_FORMATS.png.ext);
  return {
    run: { inputs, args: () => buildFrameArgs(paths[0], output, timeMs / 1000, 'png'), output },
    name: frameName(baseName(file.name), timeMs, format),
    mime: FRAME_FORMATS[format].mime,
  };
}

/** Re-encodes a PNG as JPEG with the browser's codec. */
export async function pngToJpeg(png: Blob, quality = JPEG_QUALITY): Promise<Blob> {
  const bitmap = await createImageBitmap(png);
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser can’t make JPEGs. Pick PNG instead.');
    ctx.drawImage(bitmap, 0, 0);
    return await canvas.convertToBlob({ type: 'image/jpeg', quality });
  } finally {
    bitmap.close();
  }
}
