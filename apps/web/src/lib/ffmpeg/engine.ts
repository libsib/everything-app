/**
 * The one FFmpeg engine every video/audio tool shares (ffmpeg.wasm, single-threaded core).
 *
 * - The core (`ffmpeg-core.js` + `ffmpeg-core.wasm`, ~32 MB) is self-hosted: Vite copies it
 *   from node_modules into `dist/assets` as hashed files (the `?url` imports below), so it is
 *   never in git and never comes from a CDN. It is downloaded the first time a tool runs and
 *   then served from the browser's HTTP cache.
 * - FFmpeg runs in ffmpeg.wasm's own Web Worker; this module talks to it from the page.
 * - One job at a time. Cancel = `terminate()` (kills the worker mid-command); the next run
 *   loads a fresh engine (fast: the wasm bytes are kept for the session).
 * - Inputs are mounted with WORKERFS (read in slices, not copied into memory) at
 *   `/in/<n>.<ext>`; the output is read from `/out` and deleted.
 */
import { buildInfoArgs } from '@everything/media/ffmpeg/probe';
import { FFFSType, FFmpeg } from '@ffmpeg/ffmpeg';
import coreUrl from '@ffmpeg/core?url';
import wasmUrl from '@ffmpeg/core/wasm?url';

import { JobCancelledError } from '../workerJob';
import { errorFromLog, IN_DIR, OUT_DIR, progressFraction } from './paths';
import type { EngineProgress, EngineRun, EngineStage } from './types';

export type { EngineProgress, EngineRun, EngineStage };

type Options = { onProgress?: (p: EngineProgress) => void; signal?: AbortSignal };

let ffmpeg: FFmpeg | null = null;
let loading: Promise<FFmpeg> | null = null;
/** Object URL of the downloaded wasm, kept so a reload after Cancel needs no network. */
let wasmBlobUrl: string | null = null;
let queue: Promise<unknown> = Promise.resolve();

/** Downloads the wasm with progress (fetch uses the HTTP cache, so this is once). */
async function fetchWasm(onProgress: (fraction: number | null) => void): Promise<string> {
  if (wasmBlobUrl) return wasmBlobUrl;
  let res: Response;
  try {
    res = await fetch(wasmUrl);
  } catch {
    throw new Error('Couldn’t download the video engine. Check your connection and try again.');
  }
  if (!res.ok || !res.body) {
    throw new Error(`Couldn’t download the video engine (HTTP ${res.status}). Try again.`);
  }
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    // content-length is the compressed size when the server gzips, so cap at 99%.
    onProgress(total > 0 ? Math.min(0.99, loaded / total) : null);
  }
  wasmBlobUrl = URL.createObjectURL(new Blob(chunks, { type: 'application/wasm' }));
  return wasmBlobUrl;
}

async function load(onProgress: (fraction: number | null) => void): Promise<FFmpeg> {
  if (ffmpeg) return ffmpeg;
  loading ??= (async () => {
    const wasm = await fetchWasm(onProgress);
    const instance = new FFmpeg();
    await instance.load({ coreURL: coreUrl, wasmURL: wasm });
    await instance.createDir(IN_DIR);
    await instance.createDir(OUT_DIR);
    ffmpeg = instance;
    return instance;
  })().finally(() => {
    loading = null;
  });
  return loading;
}

/** Kills the engine (and any running command). The next job loads a new one. */
function terminate() {
  ffmpeg?.terminate();
  ffmpeg = null;
}

const isTerminated = (e: unknown) => e instanceof Error && /terminate/i.test(e.message);

async function runNow(run: EngineRun, { onProgress, signal }: Options): Promise<Uint8Array> {
  if (signal?.aborted) throw new JobCancelledError();
  const report = (stage: EngineStage, progress: number | null) => onProgress?.({ stage, progress });

  report('engine', ffmpeg ? 1 : 0);
  let cancelled = false;
  const onAbort = () => {
    cancelled = true;
    terminate();
  };
  signal?.addEventListener('abort', onAbort);

  const log: string[] = [];
  const onLog = ({ message }: { message: string }) => {
    log.push(message);
    if (log.length > 400) log.splice(0, log.length - 200);
  };
  let durationSec = run.durationSec;
  let stage: EngineStage = 'work';
  const onFfProgress = (e: { progress: number; time: number }) =>
    report(stage, progressFraction(e, durationSec));

  let engine: FFmpeg | null = null;
  let mounted = false;
  try {
    engine = await load((f) => report('engine', f));
    if (cancelled) throw new JobCancelledError();
    engine.on('log', onLog);

    await engine.mount(
      FFFSType.WORKERFS,
      { blobs: run.inputs.map((i) => ({ name: i.name, data: i.data })) },
      IN_DIR,
    );
    mounted = true;

    let probeLog = '';
    if (run.probe) {
      report('probe', null);
      await engine.exec(buildInfoArgs(run.inputs.map((i) => `${IN_DIR}/${i.name}`)));
      probeLog = log.join('\n');
    }

    let measureLog = '';
    const measureArgs = run.measure?.(probeLog) ?? null;
    if (measureArgs) {
      log.length = 0;
      stage = 'measure';
      report('measure', 0);
      engine.on('progress', onFfProgress);
      await engine.exec(measureArgs);
      engine.off('progress', onFfProgress);
      measureLog = log.join('\n');
    }

    const built = run.args(probeLog, measureLog);
    const args = Array.isArray(built) ? built : built.args;
    if (!Array.isArray(built) && built.durationSec) durationSec = built.durationSec;
    log.length = 0;
    stage = 'work';
    report('work', 0);
    engine.on('progress', onFfProgress);
    const code = await engine.exec(args);
    engine.off('progress', onFfProgress);
    const fail = () => {
      // ffmpeg.wasm ends every run with an "Aborted()" line (its exit); skip it.
      const lines = log.filter((l) => !/^Aborted\(/.test(l));
      return new Error(
        run.formatError ? run.formatError(code, lines.join('\n')) : errorFromLog(code, lines),
      );
    };
    if (code !== 0) throw fail();

    const data = await engine.readFile(run.output).catch(() => {
      throw fail();
    });
    if (typeof data === 'string' || data.byteLength === 0) throw fail();
    report('work', 1);
    return data;
  } catch (e) {
    if (cancelled || isTerminated(e)) throw new JobCancelledError();
    // A failed command can leave the wasm heap in a bad state: start fresh next time.
    terminate();
    if (e instanceof Error && e.message && !/memory access|unreachable/i.test(e.message)) throw e;
    throw new Error(
      'FFmpeg crashed on this file. Try other settings, a shorter clip, or the Android app.',
    );
  } finally {
    signal?.removeEventListener('abort', onAbort);
    if (engine && ffmpeg === engine) {
      engine.off('log', onLog);
      engine.off('progress', onFfProgress);
      // Best effort: free the output and release the mounted files.
      await engine.deleteFile(run.output).catch(() => {});
      if (mounted) await engine.unmount(IN_DIR).catch(() => {});
    }
  }
}

/**
 * Runs one FFmpeg command on the shared engine (loading it first if needed) and returns the
 * output file's bytes. Jobs run one after another. Abort the signal to cancel: the engine is
 * terminated and the promise rejects with `JobCancelledError`.
 */
export function runFfmpeg(run: EngineRun, options: Options = {}): Promise<Uint8Array> {
  const job = queue.then(
    () => runNow(run, options),
    () => runNow(run, options),
  );
  queue = job.catch(() => {});
  return job;
}
