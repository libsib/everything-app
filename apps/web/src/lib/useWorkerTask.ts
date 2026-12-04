import { useCallback, useEffect, useRef, useState } from 'react';

import { JobCancelledError, runWorkerJob } from './workerJob';

export type TaskStatus<Result, Progress> =
  | { state: 'idle' }
  | { state: 'running'; progress: Progress | null }
  | { state: 'done'; result: Result }
  | { state: 'error'; message: string };

/**
 * One worker job at a time with its status, for tools that run a job, show progress and a
 * result. A new `run` (or `cancel`/`reset`) supersedes the previous job: its worker is
 * terminated and its outcome ignored. Leaving the page cancels the job.
 *
 * `run` resolves with the result, or `undefined` if the job failed, was cancelled or was
 * superseded (failures are in `status`).
 */
export function useWorkerTask<Job, Result, Progress = never>(createWorker: () => Worker) {
  const [status, setStatus] = useState<TaskStatus<Result, Progress>>({ state: 'idle' });
  const current = useRef<AbortController | null>(null);

  useEffect(() => () => current.current?.abort(), []);

  const run = useCallback(
    async (
      job: Job,
      options: { onProgress?: (p: Progress) => void; transfer?: Transferable[] } = {},
    ): Promise<Result | undefined> => {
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
        setStatus({ state: 'error', message: e instanceof Error ? e.message : String(e) });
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

  return { status, run, cancel, reset: cancel, busy: status.state === 'running' };
}
