/// Removes camera, date and location data: lossless strip for JPEG, a clean re-encode otherwise.
import { IMAGE_FORMAT_EXT, type ImageFormat } from '@everything/media/image/convert';
import { parseJpegExif, sensitiveFields, stripJpegMetadata } from '@everything/media/image/exif';

import { decodeImage, encodeBitmap } from '../../lib/imageCodec';
import { stem, type ImageOutput, type ImageOutputs } from '../../lib/imageFiles';
import { withZip } from '../../lib/imageZip';
import { serveWorkerJob } from '../../lib/workerJob';
import { cleanMethod, HEAD_BYTES, photoInfo } from './lib/info';

export type CleanJob = { files: File[] };

export type CleanResult = ImageOutputs & {
  /** Per output: hidden-data groups still found in it (should be empty), and how it was cleaned. */
  checks: { leftover: string[]; lossless: boolean }[];
};

const cleanName = (name: string, format: ImageFormat) =>
  `${stem(name)}-clean${IMAGE_FORMAT_EXT[format]}`;

async function reencode(file: File, format: ImageFormat): Promise<ImageOutput> {
  const bitmap = await decodeImage(file, file.name);
  try {
    const { width, height } = bitmap;
    let blob: Blob;
    try {
      blob = await encodeBitmap(bitmap, width, height, format, 0.95);
    } catch {
      // No WebP encoder (Safari): PNG keeps it lossless and transparent.
      format = 'png';
      blob = await encodeBitmap(bitmap, width, height, format, 1);
    }
    return { name: cleanName(file.name, format), blob, width, height };
  } finally {
    bitmap.close();
  }
}

serveWorkerJob<CleanJob, CleanResult, number>(async ({ files }, progress) => {
  const outputs: ImageOutput[] = [];
  const checks: CleanResult['checks'] = [];
  for (const [i, file] of files.entries()) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const method = cleanMethod(photoInfo(bytes.subarray(0, HEAD_BYTES)).kind);
    let out: ImageOutput;
    let lossless = false;
    const stripped = method.kind === 'strip' ? stripJpegMetadata(bytes) : null;
    if (stripped) {
      out = {
        name: cleanName(file.name, 'jpeg'),
        blob: new Blob([stripped as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }),
      };
      lossless = true;
    } else {
      out = await reencode(file, method.kind === 'reencode' ? method.format : 'jpeg');
    }
    // Re-read the output to confirm nothing sensitive is left.
    const head = new Uint8Array(await out.blob.slice(0, HEAD_BYTES).arrayBuffer());
    outputs.push(out);
    checks.push({ leftover: sensitiveFields(parseJpegExif(head)), lossless });
    progress((i + 1) / files.length);
  }
  return { ...(await withZip(outputs, 'clean-photos.zip')), checks };
});
