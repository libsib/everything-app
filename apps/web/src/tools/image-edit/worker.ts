/// Renders the edit at full resolution and encodes it (the encoder writes no EXIF/GPS).
import type { ImageFormat } from '@everything/media/image/convert';
import type { CropRect, Transform } from '@everything/media/image/edit';

import { decodeImage, encodeCanvas, makeCanvas } from '../../lib/imageCodec';
import type { ImageOutput } from '../../lib/imageFiles';
import { serveWorkerJob } from '../../lib/workerJob';
import { drawEdited } from './lib/render';

export type EditJob = {
  file: File;
  transform: Transform;
  crop: CropRect;
  width: number;
  height: number;
  format: ImageFormat;
  name: string;
};

serveWorkerJob<EditJob, ImageOutput, number>(async (job) => {
  const bitmap = await decodeImage(job.file, job.file.name);
  try {
    const { canvas, ctx } = makeCanvas(job.width, job.height);
    if (job.format === 'jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, job.width, job.height);
    }
    drawEdited(
      ctx,
      bitmap,
      bitmap.width,
      bitmap.height,
      job.transform,
      job.crop,
      job.width,
      job.height,
    );
    const blob = await encodeCanvas(canvas, job.format, 0.92);
    return { name: job.name, blob, width: job.width, height: job.height };
  } finally {
    bitmap.close();
  }
});
