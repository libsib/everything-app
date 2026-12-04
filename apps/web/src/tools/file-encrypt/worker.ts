/// Runs scrypt and the chunk loop off the main thread. See src/lib/workerJob.ts.
import { serveWorkerJob } from '../../lib/workerJob';
import { runEncryptJob, type EncryptJob, type EncryptJobResult } from './lib/jobs';
import type { StreamProgress } from './lib/stream';

serveWorkerJob<EncryptJob, EncryptJobResult, StreamProgress>((job, progress) =>
  runEncryptJob(job, progress),
);
