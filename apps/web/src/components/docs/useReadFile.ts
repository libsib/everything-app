import { useEffect } from 'react';

import { useWorkerJob } from '../../lib/useWorkerJob';

/**
 * Reads the open file once in a worker (`job` must be stable, e.g. memoized on the file) and
 * calls `onRead` when it worked, so only readable files go into the recents.
 */
export function useReadFile<Job, Result>(createWorker: () => Worker, job: Job, onRead: () => void) {
  const { run, status } = useWorkerJob<Job, Result>(createWorker);
  useEffect(() => {
    void run(job).then((result) => {
      if (result !== undefined) onRead();
    });
  }, [run, job, onRead]);
  return status;
}
