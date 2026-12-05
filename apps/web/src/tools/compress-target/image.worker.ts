/// Compresses a photo to the largest JPEG under a target size (searchKbTarget + canvas).
import { decodeImage } from '../../lib/imageCodec';
import { stem } from '../../lib/imageFiles';
import { jpegUnder } from '../../lib/jpegSearch';
import { serveWorkerJob } from '../../lib/workerJob';
import type { TargetJob, TargetResult } from './lib/types';

serveWorkerJob<TargetJob, TargetResult, number>(async ({ file, targetBytes }, progress) => {
  const bitmap = await decodeImage(file, file.name);
  try {
    const { candidate, metTarget } = await jpegUnder(bitmap, targetBytes, progress);
    progress(1);
    return {
      kind: 'done',
      output: { name: `${stem(file.name)}-compressed.jpg`, blob: candidate.blob },
      beforeBytes: file.size,
      afterBytes: candidate.size,
      targetBytes,
      hitTarget: metTarget,
      note: metTarget
        ? undefined
        : 'Scaled down to the minimum practical size, but the image remains above your target.',
    };
  } finally {
    bitmap.close();
  }
});
