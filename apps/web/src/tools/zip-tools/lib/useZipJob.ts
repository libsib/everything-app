import { useCallback, useEffect, useRef, useState } from 'react';

import { JobCancelledError, runWorkerJob } from '../../../lib/workerJob';
import type { ZipJob, ZipJobResult } from './jobs';

export type JobStatus<R> =
  | { state: 'idle' }
  | { state: 'running'; progress: number | null }
  | { state: 'done'; result: R }
  | { state: 'error'; message: string };

const createWorker = () =>
  new Worker(new URL('../worker.ts', import.meta.url), { type: 'module', name: 'zip-tools' });

/** One zip job at a time in a worker, with progress and cancel. */
export function useZipJob<K extends ZipJobResult['kind']>() {
  type R = Extract<ZipJobResult, { kind: K }>;
  const [status, setStatus] = useState<JobStatus<R>>({ state: 'idle' });
  const job = useRef<AbortController | null>(null);

  useEffect(() => () => job.current?.abort(), []);

  const run = useCallback((request: ZipJob & { kind: K }): Promise<R | null> => {
    job.current?.abort();
    const controller = new AbortController();
    job.current = controller;
    setStatus({ state: 'running', progress: null });
    return runWorkerJob<ZipJob, ZipJobResult, number>(createWorker, request, {
      signal: controller.signal,
      onProgress: (progress) => setStatus({ state: 'running', progress }),
    }).then(
      (result) => {
        if (job.current !== controller) return null;
        job.current = null;
        setStatus({ state: 'done', result: result as R });
        return result as R;
      },
      (e: unknown) => {
        if (e instanceof JobCancelledError || job.current !== controller) return null;
        job.current = null;
        setStatus({ state: 'error', message: e instanceof Error ? e.message : String(e) });
        return null;
      },
    );
  }, []);

  const cancel = useCallback(() => {
    job.current?.abort();
    job.current = null;
    setStatus({ state: 'idle' });
  }, []);

  const reset = useCallback(() => {
    if (!job.current) setStatus({ state: 'idle' });
  }, []);

  return { status, run, cancel, reset };
}
