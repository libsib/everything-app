/**
 * One job per Web Worker, with progress and cancel. Heavy tool work (scrypt, chunk
 * loops, PDF/zip processing) runs off the main thread so the page never freezes.
 *
 * Tool side (main thread):
 *
 *   const result = await runWorkerJob<MyJob, MyResult, MyProgress>(
 *     () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
 *     job,
 *     { onProgress, signal },
 *   );
 *
 * Worker side (`worker.ts`):
 *
 *   serveWorkerJob<MyJob, MyResult, MyProgress>((job, progress) => doTheWork(job, progress));
 *
 * The `new URL('./worker.ts', import.meta.url)` must be written literally in the
 * tool's code: that is how Vite finds and bundles the worker.
 *
 * Cancel = `signal.abort()`: the worker is terminated at once (even mid-scrypt) and
 * the promise rejects with a `JobCancelledError`. A finished job also terminates its
 * worker, so each job starts clean and its memory is released.
 *
 * Messages are structured-cloned: File/Blob, Uint8Array, plain objects are fine; class
 * instances lose their prototype, so errors cross as `{ message }` and are rethrown as
 * `JobError` with the same (user-facing) message.
 */

type FromWorker<Result, Progress> =
  | { type: 'progress'; progress: Progress }
  | { type: 'done'; result: Result }
  | { type: 'error'; message: string };

/** The job was cancelled with its AbortSignal. Tools usually show nothing for it. */
export class JobCancelledError extends Error {
  constructor() {
    super('Cancelled');
    this.name = 'JobCancelledError';
  }
}

/** The worker threw; `message` is the original error's message. */
export class JobError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'JobError';
  }
}

export type WorkerJobOptions<Progress> = {
  onProgress?: (progress: Progress) => void;
  signal?: AbortSignal;
  /** Objects to transfer instead of copy (e.g. a big ArrayBuffer). */
  transfer?: Transferable[];
};

export function runWorkerJob<Job, Result, Progress = never>(
  createWorker: () => Worker,
  job: Job,
  { onProgress, signal, transfer = [] }: WorkerJobOptions<Progress> = {},
): Promise<Result> {
  return new Promise<Result>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new JobCancelledError());
      return;
    }
    const worker = createWorker();
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      worker.terminate();
      signal?.removeEventListener('abort', onAbort);
      fn();
    };
    const onAbort = () => finish(() => reject(new JobCancelledError()));
    signal?.addEventListener('abort', onAbort);

    worker.onmessage = (e: MessageEvent<FromWorker<Result, Progress>>) => {
      const msg = e.data;
      if (msg.type === 'progress') {
        if (!settled) onProgress?.(msg.progress);
      } else if (msg.type === 'done') {
        finish(() => resolve(msg.result));
      } else {
        finish(() => reject(new JobError(msg.message)));
      }
    };
    // The worker script failed to load or threw outside the handler.
    worker.onerror = (e) => {
      e.preventDefault();
      finish(() =>
        reject(
          new JobError(
            e.message || 'The tool stopped unexpectedly. Reload the page and try again.',
          ),
        ),
      );
    };
    worker.onmessageerror = () =>
      finish(() => reject(new JobError('The tool sent back data the page could not read.')));

    worker.postMessage(job, transfer);
  });
}

/**
 * Call once at the top level of a worker module. Runs `handler` for the job the
 * page posts and sends back progress, the result, or the error message.
 */
export function serveWorkerJob<Job, Result, Progress = never>(
  handler: (job: Job, progress: (p: Progress) => void) => Promise<Result>,
  /** Objects in the result to transfer instead of copy. */
  transferOf?: (result: Result) => Transferable[],
): void {
  // In a worker `self` is the DedicatedWorkerGlobalScope; the app's lib is DOM, so
  // describe just the two members used here.
  const scope = self as unknown as {
    onmessage: ((e: MessageEvent<Job>) => void) | null;
    postMessage(message: FromWorker<Result, Progress>, transfer?: Transferable[]): void;
  };
  scope.onmessage = (e) => {
    handler(e.data, (progress) => scope.postMessage({ type: 'progress', progress })).then(
      (result) => scope.postMessage({ type: 'done', result }, transferOf?.(result) ?? []),
      (error: unknown) =>
        scope.postMessage({
          type: 'error',
          message: error instanceof Error ? error.message : String(error),
        }),
    );
  };
}
