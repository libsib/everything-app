/// Creates, lists and extracts zips off the main thread. See src/lib/workerJob.ts.
import { serveWorkerJob } from '../../lib/workerJob';
import { runZipJob, type ZipJob, type ZipJobResult } from './lib/jobs';

serveWorkerJob<ZipJob, ZipJobResult, number>((job, progress) => runZipJob(job, progress));
