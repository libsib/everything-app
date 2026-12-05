/// Passport/visa/social presets (crop + resize) and "under N KB" with the browser's codec.
import { DIMENSION_JPEG_QUALITY } from '@everything/media/image/kb-target';
import {
  centeredCropRect,
  DIMENSION_PRESETS,
  type DimensionPreset,
  type DimensionPresetId,
} from '@everything/media/image/presets';

import { fitLongEdge } from '../../lib/canvasJpeg';
import { decodeImage, encodeCanvas, makeCanvas } from '../../lib/imageCodec';
import { stem, type ImageOutput, type ImageOutputs } from '../../lib/imageFiles';
import { withZip } from '../../lib/imageZip';
import { jpegUnderKb } from '../../lib/jpegSearch';
import { serveWorkerJob } from '../../lib/workerJob';

export type PresetsJob = {
  files: File[];
  options: { mode: 'dimension'; presetId: DimensionPresetId } | { mode: 'kb'; targetKb: number };
};

export type PresetsResult = ImageOutputs & {
  /** Per output (same order as `files`): did it get under the KB target? */
  metTarget: boolean[];
  beforeBytes: number;
  afterBytes: number;
};

async function toPreset(bitmap: ImageBitmap, preset: DimensionPreset) {
  let crop = { originX: 0, originY: 0, width: bitmap.width, height: bitmap.height };
  let size = { width: bitmap.width, height: bitmap.height };
  if (preset.width && preset.height) {
    crop = centeredCropRect(bitmap.width, bitmap.height, preset.width, preset.height);
    size = { width: preset.width, height: preset.height };
  } else if (preset.maxEdge) {
    size = fitLongEdge(bitmap.width, bitmap.height, preset.maxEdge);
  }
  const { canvas, ctx } = makeCanvas(size.width, size.height);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size.width, size.height);
  ctx.drawImage(
    bitmap,
    crop.originX,
    crop.originY,
    crop.width,
    crop.height,
    0,
    0,
    size.width,
    size.height,
  );
  return { blob: await encodeCanvas(canvas, 'jpeg', DIMENSION_JPEG_QUALITY), ...size };
}

serveWorkerJob<PresetsJob, PresetsResult, number>(async ({ files, options }, progress) => {
  const preset =
    options.mode === 'dimension'
      ? DIMENSION_PRESETS.find((p) => p.id === options.presetId)
      : undefined;
  if (options.mode === 'dimension' && !preset) throw new Error('Unknown preset.');
  if (options.mode === 'kb' && !(options.targetKb >= 1)) {
    throw new Error('Enter a valid target size in KB (at least 1 KB).');
  }

  const outputs: ImageOutput[] = [];
  const metTarget: boolean[] = [];
  let beforeBytes = 0;
  for (const [i, file] of files.entries()) {
    const bitmap = await decodeImage(file, file.name);
    try {
      if (preset) {
        const out = await toPreset(bitmap, preset);
        outputs.push({ name: `${stem(file.name)}-${preset.id}.jpg`, ...out });
        metTarget.push(true);
      } else if (options.mode === 'kb') {
        const found = await jpegUnderKb(bitmap, options.targetKb, (f) =>
          progress((i + f) / files.length),
        );
        const { blob, width, height } = found.candidate;
        const tag = Math.round(options.targetKb);
        outputs.push({ name: `${stem(file.name)}-under-${tag}kb.jpg`, blob, width, height });
        metTarget.push(found.metTarget);
      }
    } finally {
      bitmap.close();
    }
    beforeBytes += file.size;
    progress((i + 1) / files.length);
  }
  const zipName = preset
    ? `${preset.id}-photos.zip`
    : `photos-under-${Math.round(options.mode === 'kb' ? options.targetKb : 0)}kb.zip`;
  const zipped = await withZip(outputs, zipName);
  const afterBytes = outputs.reduce((n, o) => n + o.blob.size, 0);
  return { ...zipped, metTarget, beforeBytes, afterBytes };
});
