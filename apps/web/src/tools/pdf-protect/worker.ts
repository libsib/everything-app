/// Checks, locks and unlocks off the main thread. See src/lib/workerJob.ts.
import type { PdfProgress } from '../../lib/pdf';
import { serveWorkerJob } from '../../lib/workerJob';
import { runProtectJob, type ProtectJob, type ProtectResult } from './lib/jobs';

serveWorkerJob<ProtectJob, ProtectResult, PdfProgress>((job, progress) =>
  runProtectJob(job, progress),
);
