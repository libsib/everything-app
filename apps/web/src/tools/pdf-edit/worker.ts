/// Draws Edit PDF annotations and swaps in redacted page images, off the page's thread.
import { serveWorkerJob } from '../../lib/workerJob';
import { runEditJob, type EditJob, type EditResult } from './lib/jobs';

serveWorkerJob<EditJob, EditResult>(runEditJob);
