import { useCallback, useMemo, useRef, useState } from 'react';

export type TaskState<T> =
  | { status: 'idle' }
  | { status: 'running' }
  | { status: 'done'; result: T }
  | { status: 'error'; message: string };

/**
 * Runs one async job at a time and tracks idle/running/done/error.
 * Results of a job started before reset() are ignored.
 */
export function useTask<T>() {
  const [state, setState] = useState<TaskState<T>>({ status: 'idle' });
  const runId = useRef(0);

  const run = useCallback(async (job: () => Promise<T>) => {
    const id = ++runId.current;
    setState({ status: 'running' });
    try {
      const result = await job();
      if (id === runId.current) setState({ status: 'done', result });
    } catch (e) {
      if (id === runId.current) {
        setState({ status: 'error', message: e instanceof Error ? e.message : String(e) });
      }
    }
  }, []);

  const reset = useCallback(() => {
    runId.current++;
    setState({ status: 'idle' });
  }, []);

  return useMemo(() => ({ state, run, reset }), [state, run, reset]);
}
