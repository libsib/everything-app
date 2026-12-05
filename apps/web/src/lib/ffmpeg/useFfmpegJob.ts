import { useCallback, useEffect, useRef, useState } from 'react';

import { JobCancelledError } from '../workerJob';
import { runFfmpeg, type EngineRun, type EngineStage } from './engine';

export type FfmpegStatus<Result> =
  | { state: 'idle' }
  | { state: 'running'; stage: EngineStage; progress: number | null }
  | { state: 'done'; result: Result }
  | { state: 'error'; message: string };

const messageOf = (e: unknown) =>
  e instanceof Error && e.message ? e.message : 'Something went wrong.';

/**
 * One FFmpeg job as React state: idle → running (engine download, probe, work) → done/error.
 * `finish` turns the output bytes into the tool's result (usually a Blob). A new run,
 * `cancel()` or leaving the page cancels the previous job (the engine is terminated).
 */
export function useFfmpegJob<Result>() {
  const [status, setStatus] = useState<FfmpegStatus<Result>>({ state: 'idle' });
  const current = useRef<AbortController | null>(null);

  useEffect(() => () => current.current?.abort(), []);

  const run = useCallback(
    (job: EngineRun, finish: (bytes: Uint8Array<ArrayBuffer>) => Result | Promise<Result>) => {
      current.current?.abort();
      const controller = new AbortController();
      current.current = controller;
      const mine = () => current.current === controller;
      setStatus({ state: 'running', stage: 'engine', progress: null });
      runFfmpeg(job, {
        signal: controller.signal,
        onProgress: ({ stage, progress }) => {
          if (mine()) setStatus({ state: 'running', stage, progress });
        },
      })
        .then((bytes) => finish(bytes as Uint8Array<ArrayBuffer>))
        .then(
          (result) => {
            if (mine()) setStatus({ state: 'done', result });
          },
          (e) => {
            if (e instanceof JobCancelledError || !mine()) return;
            setStatus({ state: 'error', message: messageOf(e) });
          },
        );
    },
    [],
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
