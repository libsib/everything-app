/// Hashes a file chunk by chunk off the main thread. See src/lib/workerJob.ts.
import { serveWorkerJob } from '../../lib/workerJob';
import { hashBlob, type HashFileJob } from './lib/hash';

serveWorkerJob<HashFileJob, string, number>((job, progress) => hashBlob(job, progress));
