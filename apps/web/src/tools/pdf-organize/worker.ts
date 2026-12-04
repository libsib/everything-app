/// Organizes pages off the main thread. See src/lib/workerJob.ts.
import type { PdfJobResult, PdfProgress } from '../../lib/pdf';
import { serveWorkerJob } from '../../lib/workerJob';
import { runOrganizeJob, type OrganizeJob } from './lib/jobs';

serveWorkerJob<OrganizeJob, PdfJobResult, PdfProgress>((job, progress) =>
  runOrganizeJob(job, progress),
);
