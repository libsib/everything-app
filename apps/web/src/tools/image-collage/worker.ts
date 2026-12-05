/// Composes the collage at export size (2160 px long edge) and encodes it as a JPEG.
import { coverSize, exportSize, type AspectId, type Cell } from '@everything/media/image/collage';

import { fitLongEdge } from '../../lib/canvasJpeg';
import { decodeImage, encodeCanvas, makeCanvas } from '../../lib/imageCodec';
import type { ImageOutput } from '../../lib/imageFiles';
import { serveWorkerJob } from '../../lib/workerJob';
import { collageRects, drawCollage, type CollagePhoto, type CollageStyle } from './lib/draw';

export type CollageJob = {
  files: File[];
  cells: Cell[];
  aspect: AspectId;
  style: CollageStyle;
};

/** Photos are never kept larger than this while composing, to bound memory (as in the app). */
const MAX_SOURCE_EDGE = 2400;

serveWorkerJob<CollageJob, ImageOutput, number>(
  async ({ files, cells, aspect, style }, progress) => {
    const size = exportSize(aspect);
    const rects = collageRects(cells, size.width, size.height, style.spacing, style.radius);
    const photos: CollagePhoto[] = [];
    try {
      for (const [i, file] of files.entries()) {
        // Decode, then keep only roughly the size its cell needs (never upscaled).
        const full = await decodeImage(file, file.name);
        const { rect } = rects[i];
        const cover = coverSize(full.width, full.height, rect.width, rect.height);
        const need = cover ? Math.ceil(Math.max(cover.width, cover.height)) : MAX_SOURCE_EDGE;
        const fit = fitLongEdge(full.width, full.height, Math.min(MAX_SOURCE_EDGE, need));
        let source = full;
        if (fit.width < full.width) {
          source = await createImageBitmap(full, {
            resizeWidth: fit.width,
            resizeHeight: fit.height,
            resizeQuality: 'high',
          });
          full.close();
        }
        photos.push({ source, width: source.width, height: source.height });
        progress(((i + 1) / files.length) * 0.8);
      }
      const { canvas, ctx } = makeCanvas(size.width, size.height);
      drawCollage(ctx, size.width, size.height, cells, photos, style);
      const blob = await encodeCanvas(canvas, 'jpeg', 0.92);
      progress(1);
      return { name: 'collage.jpg', blob, ...size };
    } finally {
      for (const p of photos) (p?.source as ImageBitmap | undefined)?.close();
    }
  },
);
