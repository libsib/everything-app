/// Resizes each picked image (pixels, percent or a social size with fit/fill) on a canvas.
import { compressFormat, sourceFormat } from '@everything/media/image/compress';
import { IMAGE_FORMAT_EXT } from '@everything/media/image/convert';
import { resizedName } from '@everything/media/image/resize';

import { decodeImage, encodeCanvas, makeCanvas } from '../../lib/imageCodec';
import type { ImageOutput, ImageOutputs } from '../../lib/imageFiles';
import { withZip } from '../../lib/imageZip';
import { serveWorkerJob } from '../../lib/workerJob';
import { drawPlan, planResize, type ResizeSpec } from './lib/plan';

/** High quality: resizing shouldn't also visibly compress. */
const QUALITY = 0.92;

export type ResizeJob = { files: File[]; spec: ResizeSpec; canWebp: boolean };

export type ResizeResult = ImageOutputs & {
  failed: { name: string; message: string }[];
};

serveWorkerJob<ResizeJob, ResizeResult, number>(async ({ files, spec, canWebp }, progress) => {
  const outputs: ImageOutput[] = [];
  const failed: ResizeResult['failed'] = [];
  for (const [i, file] of files.entries()) {
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await decodeImage(file, file.name);
      const src = { width: bitmap.width, height: bitmap.height };
      const plan = planResize(src, spec);
      if (!plan.ok) throw new Error(`“${file.name}”: ${plan.message}`);
      // Keeps JPEG/PNG/WebP; other types (GIF, AVIF, HEIC…) become JPEG.
      const format = compressFormat('keep', sourceFormat(file.name, file.type), canWebp);
      const bars = plan.placement.kind === 'fit' && plan.placement.letterboxed;
      const background =
        spec.mode === 'social' && bars ? spec.background : format === 'jpeg' ? '#ffffff' : null;
      const { canvas, ctx } = makeCanvas(plan.target.width, plan.target.height);
      drawPlan(ctx, bitmap, src, plan.placement, 1, background);
      const blob = await encodeCanvas(canvas, format, QUALITY);
      outputs.push({
        name: resizedName(file.name, plan.target, IMAGE_FORMAT_EXT[format]),
        blob,
        ...plan.target,
      });
    } catch (e) {
      failed.push({ name: file.name, message: e instanceof Error ? e.message : String(e) });
    } finally {
      bitmap?.close();
    }
    progress((i + 1) / files.length);
  }
  if (outputs.length === 0 && failed.length > 0) throw new Error(failed[0].message);
  return { ...(await withZip(outputs, 'resized-images.zip')), failed };
});
