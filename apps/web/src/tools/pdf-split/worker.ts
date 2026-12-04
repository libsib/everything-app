/// Splits off the main thread. See src/lib/workerJob.ts.
import type { PdfJobResult, PdfProgress } from '../../lib/pdf';
import { serveWorkerJob } from '../../lib/workerJob';
import { runSplitJob, type SplitJob } from './lib/jobs';

serveWorkerJob<SplitJob, PdfJobResult, PdfProgress>((job, progress) => runSplitJob(job, progress));
