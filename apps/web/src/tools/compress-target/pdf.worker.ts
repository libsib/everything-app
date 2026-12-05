/// Compresses a PDF under a target size (pdf-lib lives only in this worker's chunk).
import { serveWorkerJob } from '../../lib/workerJob';
import { reencodePdfJpeg } from '../pdf-compress/lib/reencode';
import { compressPdfToTarget } from './lib/pdfTarget';
import type { TargetJob, TargetResult } from './lib/types';

serveWorkerJob<TargetJob, TargetResult, number>((job, progress) =>
  compressPdfToTarget(job, reencodePdfJpeg, progress),
);
