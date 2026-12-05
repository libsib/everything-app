import { useCallback, useEffect, useRef, useState } from 'react';

import { JobCancelledError, runWorkerJob } from './workerJob';

export type JobStatus<Result, Progress> =
  | { state: 'idle' }
  | { state: 'running'; progress: Progress | null }
  | { state: 'done'; result: Result }
  | { state: 'error'; message: string };

export type RunOptions<Progress> = {
  /** Called with each progress message of this run (as well as updating `status`). */
  onProgress?: (progress: Progress) => void;
  /** Objects to transfer to the worker instead of copying them. */
  transfer?: Transferable[];
};

const messageOf = (e: unknown) =>
  e instanceof Error && e.message ? e.message : 'Something went wrong.';

/**
 * `runWorkerJob` as React state: idle → running (with progress) → done / error, one job at
 * a time. A new `run` (or `cancel`) supersedes the previous job: its worker is terminated
 * and its outcome ignored. Leaving the page cancels a running job.
 *
 * `run` also resolves with the result, or `undefined` if the job failed, was cancelled or
 * was superseded (failures are in `status`), so callers can read `status` or await `run`.
 */
export function useWorkerJob<Job, Result, Progress = never>(createWorker: () => Worker) {
  const [status, setStatus] = useState<JobStatus<Result, Progress>>({ state: 'idle' });
  const current = useRef<AbortController | null>(null);

  useEffect(() => () => current.current?.abort(), []);

  const run = useCallback(
    async (job: Job, options: RunOptions<Progress> = {}): Promise<Result | undefined> => {
      current.current?.abort();
      const controller = new AbortController();
      current.current = controller;
      setStatus({ state: 'running', progress: null });
      try {
        const result = await runWorkerJob<Job, Result, Progress>(createWorker, job, {
          signal: controller.signal,
          transfer: options.transfer,
          onProgress: (progress) => {
            if (current.current !== controller) return;
            options.onProgress?.(progress);
            setStatus({ state: 'running', progress });
          },
        });
        if (current.current !== controller) return undefined;
        current.current = null;
        setStatus({ state: 'done', result });
        return result;
      } catch (e) {
        if (e instanceof JobCancelledError || current.current !== controller) return undefined;
        current.current = null;
        setStatus({ state: 'error', message: messageOf(e) });
        return undefined;
      }
    },
    [createWorker],
  );

  /** Stops the running job (if any) and goes back to idle. */
  const cancel = useCallback(() => {
    current.current?.abort();
    current.current = null;
    setStatus({ state: 'idle' });
  }, []);

  /** Clears a finished result or error (e.g. after an option changed); a running job goes on. */
  const reset = useCallback(() => {
    setStatus((s) => (s.state === 'running' ? s : { state: 'idle' }));
  }, []);

  return { status, busy: status.state === 'running', run, cancel, reset };
}
