/**
 * Pure glue between the browser and ffmpeg.wasm's virtual file system (no DOM, no FFmpeg,
 * so bun can test it): input/output paths, size limits and progress maths.
 *
 * Inputs are mounted read-only (WORKERFS) at `/in/<index>.<ext>`, so FFmpeg reads the picked
 * File in slices instead of copying it into memory. Outputs are written to `/out/<name>`
 * (in memory), read back once and deleted.
 */
import { formatBytes } from '@everything/shared';

import type { EngineInput } from './types';

export const IN_DIR = '/in';
export const OUT_DIR = '/out';

/** File pickers: MIME wildcards plus extensions (some browsers give mkv/3gp no type). */
export const VIDEO_ACCEPT = 'video/*,.mp4,.m4v,.mov,.mkv,.webm,.3gp,.avi';
export const AUDIO_ACCEPT = 'audio/*,.mp3,.m4a,.aac,.wav,.flac,.ogg,.opus,.wma,.amr';

/** Lower-case extension of a file name (letters/digits only, max 5), or '' when none. */
export function safeExt(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  if (dot <= 0) return '';
  const ext = fileName.slice(dot + 1).toLowerCase();
  return /^[a-z0-9]{1,5}$/.test(ext) ? ext : '';
}

/**
 * Name of input `index` inside `/in`. The user's file name never reaches FFmpeg (no
 * escaping issues); only its extension does, which helps FFmpeg pick the demuxer.
 */
export function inputName(index: number, fileName: string): string {
  const ext = safeExt(fileName);
  return ext ? `${index}.${ext}` : String(index);
}

export function inputPath(index: number, fileName: string): string {
  return `${IN_DIR}/${inputName(index, fileName)}`;
}

/** Engine inputs for picked files, and the virtual path of each (`/in/0.mp4`, `/in/1.mov`…). */
export function mountFiles(files: readonly File[]): { inputs: EngineInput[]; paths: string[] } {
  const inputs = files.map((data, i) => ({ name: inputName(i, data.name), data }));
  return { inputs, paths: inputs.map((i) => `${IN_DIR}/${i.name}`) };
}

/** MP4/MOV family: their codecs (H.264/HEVC + AAC) can be stream-copied into an MP4. */
export function isMp4Family(fileName: string): boolean {
  return ['mp4', 'm4v', 'mov', '3gp'].includes(safeExt(fileName));
}

/** `/out/result.<ext>`; `ext` may be given with or without the dot. */
export function outputPath(ext: string): string {
  return `${OUT_DIR}/result.${ext.replace(/^\./, '')}`;
}

/** `holiday.final.mp4` -> `holiday.final`. */
export function baseName(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return (dot > 0 ? fileName.slice(0, dot) : fileName) || 'file';
}

/**
 * ffmpeg.wasm is single-threaded and memory-bound (a 2 GB wasm heap; outputs live in memory).
 * Inputs are not copied in (they're mounted), but above this it gets slow and risky.
 */
export const WARN_BYTES = 200 * 1024 * 1024;
/** Total input size we refuse to start with. */
export const MAX_BYTES = 1024 * 1024 * 1024;

export type SizeCheck =
  { kind: 'ok' } | { kind: 'warn'; message: string } | { kind: 'refuse'; message: string };

export function checkInputSize(totalBytes: number): SizeCheck {
  if (totalBytes > MAX_BYTES) {
    return {
      kind: 'refuse',
      message: `That’s ${formatBytes(totalBytes)}. The browser version handles up to ${formatBytes(MAX_BYTES)}; use the Android app for bigger files.`,
    };
  }
  if (totalBytes > WARN_BYTES) {
    return {
      kind: 'warn',
      message: `Large file (${formatBytes(totalBytes)}). In the browser this can take a long time and use a lot of memory. The Android app is much faster.`,
    };
  }
  return { kind: 'ok' };
}

/** True when the inputs are small enough to start. */
export const sizeAllowed = (totalBytes: number) => checkInputSize(totalBytes).kind !== 'refuse';

/** Size of the FFmpeg engine (wasm + JS) the first run downloads, for the loading note. */
export const ENGINE_MB = 32;

/**
 * Progress 0..1 from FFmpeg's progress event. `timeUs` is the output time in microseconds;
 * with a known output length that is the most reliable measure (FFmpeg's own `progress`
 * is relative to the *input* length, which is wrong for trims, GIFs and speed changes).
 */
export function progressFraction(
  event: { progress: number; time: number },
  expectedSec?: number,
): number | null {
  const clamp = (n: number) => Math.min(0.99, Math.max(0, n));
  if (expectedSec && expectedSec > 0 && event.time > 0) {
    return clamp(event.time / 1_000_000 / expectedSec);
  }
  if (Number.isFinite(event.progress) && event.progress > 0 && event.progress <= 1) {
    return clamp(event.progress);
  }
  return null;
}

/** Last few meaningful log lines, for an error message. */
export function errorFromLog(code: number, log: readonly string[]): string {
  const text = log.join('\n');
  if (
    /matches no streams|does not contain any stream|Output file .* does not contain/i.test(text)
  ) {
    return 'This file doesn’t have the track this tool needs (video or audio).';
  }
  if (/Invalid data found|could not find codec parameters|moov atom not found/i.test(text)) {
    return 'FFmpeg couldn’t read this file. It may be damaged or in an unsupported format.';
  }
  if (/Unknown encoder|Encoder not found/i.test(text)) {
    return 'This format isn’t supported by the browser version of FFmpeg.';
  }
  if (/memory|OOM|Cannot allocate/i.test(text)) {
    return 'The browser ran out of memory. Try a shorter or smaller file, or the Android app.';
  }
  const last = [...log].reverse().find((l) => l.trim() && !/^\s*(Aborted|frame=|size=)/.test(l));
  return last ? `FFmpeg failed: ${last.trim()}` : `FFmpeg failed (code ${code}).`;
}
