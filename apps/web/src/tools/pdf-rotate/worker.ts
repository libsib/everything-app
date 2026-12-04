/// Rotates off the main thread. See src/lib/workerJob.ts.
import type { PdfJobResult, PdfProgress } from '../../lib/pdf';
import { serveWorkerJob } from '../../lib/workerJob';
import { runRotateJob, type RotateJob } from './lib/jobs';

serveWorkerJob<RotateJob, PdfJobResult, PdfProgress>((job, progress) =>
  runRotateJob(job, progress),
);
