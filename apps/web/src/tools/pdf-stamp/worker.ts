/// Stamps pages off the main thread. See src/lib/workerJob.ts.
import type { PdfJobResult, PdfProgress } from '../../lib/pdf';
import { serveWorkerJob } from '../../lib/workerJob';
import { runStampJob, type StampJob } from './lib/jobs';

serveWorkerJob<StampJob, PdfJobResult, PdfProgress>((job, progress) => runStampJob(job, progress));
