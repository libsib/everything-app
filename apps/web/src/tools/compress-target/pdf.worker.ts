/// Compresses a PDF under a target size (pdf-lib lives only in this worker's chunk).
import { serveWorkerJob } from '../../lib/workerJob';
import { reencodePdfJpeg } from '../pdf-compress/lib/reencode';
import { buildRasterPdfForTarget, compressPdfToTarget } from './lib/pdfTarget';
import type { PdfTargetJob, TargetResult } from './lib/types';

serveWorkerJob<PdfTargetJob, TargetResult, number>((job, progress) =>
  job.kind === 'build-raster'
    ? buildRasterPdfForTarget(job)
    : compressPdfToTarget(job, reencodePdfJpeg, progress),
);
