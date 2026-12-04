/// Merges off the main thread. See src/lib/workerJob.ts.
import type { PdfJobResult, PdfProgress } from '../../lib/pdf';
import { serveWorkerJob } from '../../lib/workerJob';
import { runMergeJob, type MergeJob } from './lib/jobs';

serveWorkerJob<MergeJob, PdfJobResult, PdfProgress>((job, progress) => runMergeJob(job, progress));
