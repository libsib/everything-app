import { useCallback, useEffect, useRef, useState } from 'react';

import { JobCancelledError, runWorkerJob } from './workerJob';

export type JobStatus<Result, Progress> =
  | { state: 'idle' }
  | { state: 'running'; progress: Progress | null }
  | { state: 'done'; result: Result }
  | { state: 'error'; message: string };

const messageOf = (e: unknown) =>
  e instanceof Error && e.message ? e.message : 'Something went wrong.';

/**
 * `runWorkerJob` as React state: idle → running (with progress) → done / error.
 * Only the latest run updates the state; `cancel()` terminates its worker, and leaving the
 * page cancels a running job.
 */
export function useWorkerJob<Job, Result, Progress = never>(createWorker: () => Worker) {
  const [status, setStatus] = useState<JobStatus<Result, Progress>>({ state: 'idle' });
  const current = useRef<AbortController | null>(null);

  useEffect(() => () => current.current?.abort(), []);

  const run = useCallback(
    (job: Job) => {
      current.current?.abort();
      const controller = new AbortController();
      current.current = controller;
      setStatus({ state: 'running', progress: null });
      runWorkerJob<Job, Result, Progress>(createWorker, job, {
        signal: controller.signal,
        onProgress: (progress) => {
          if (current.current === controller) setStatus({ state: 'running', progress });
        },
      }).then(
        (result) => {
          if (current.current === controller) setStatus({ state: 'done', result });
        },
        (e) => {
          if (e instanceof JobCancelledError || current.current !== controller) return;
          setStatus({ state: 'error', message: messageOf(e) });
        },
      );
    },
    [createWorker],
  );

  const cancel = useCallback(() => {
    current.current?.abort();
    current.current = null;
    setStatus({ state: 'idle' });
  }, []);

  /** Clears a finished result or error (e.g. after an option changed). */
  const reset = useCallback(() => {
    setStatus((s) => (s.state === 'running' ? s : { state: 'idle' }));
  }, []);

  return { status, busy: status.state === 'running', run, cancel, reset };
}
