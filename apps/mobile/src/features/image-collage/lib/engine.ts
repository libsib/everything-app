import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import {
  copyToOutput,
  deleteFile,
  toFileUri,
  transformImage,
  type OutputFile,
  type PickedImage,
} from '@/core/media';
import { coverSize, type Rect } from '@everything/media/image/collage';

export type CanvasViewRef = ComponentRef<typeof View>;

/** Sources are never kept larger than this before composing, to bound memory. */
const MAX_SOURCE_EDGE = 2400;

/**
 * Re-encodes each photo at roughly the size its export cell needs (never upscales, never
 * above MAX_SOURCE_EDGE) so composing nine full-res camera shots doesn't exhaust memory.
 * Returns temp file uris in the same order; the caller deletes them.
 */
export async function prepareSources(
  images: readonly PickedImage[],
  rects: readonly Rect[],
  onProgress: (p: number) => void,
): Promise<string[]> {
  const uris: string[] = [];
  try {
    for (let i = 0; i < images.length; i++) {
      const img = images[i];
      const rect = rects[i];
      const need = coverSize(img.width, img.height, rect.width, rect.height);
      const maxEdge = need
        ? Math.min(MAX_SOURCE_EDGE, Math.ceil(Math.max(need.width, need.height)))
        : MAX_SOURCE_EDGE;
      const res = await transformImage(img.uri, {
        width: img.width,
        height: img.height,
        maxEdge,
        format: 'jpeg',
        quality: 0.95,
      });
      uris.push(res.uri);
      onProgress((i + 1) / images.length);
    }
    return uris;
  } catch (e) {
    uris.forEach(deleteFile);
    throw e;
  }
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/**
 * Captures the rendered collage view as a JPEG at its native pixel size. The caller sizes the
 * view (in dp) so that equals the export size: view-shot's own width/height options just
 * rescale the bitmap on Android (blurry) and are in points on iOS, so we don't use them.
 */
export async function captureCollage(view: RefObject<CanvasViewRef | null>): Promise<OutputFile> {
  // Let the freshly loaded images reach the screen before snapshotting.
  await nextFrame();
  await nextFrame();
  const tmp = toFileUri(
    await captureRef(view, { format: 'jpg', quality: 0.92, result: 'tmpfile' }),
  );
  try {
    return await copyToOutput(tmp, 'collage.jpg');
  } finally {
    deleteFile(tmp);
  }
}
