/**
 * The ONLY file in src/ that talks to the local ffmpeg Expo module (Android).
 */
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import { baseName, reserveOutputPath, type OutputFile } from '@/core/media';

import FFmpeg from '../../../../modules/ffmpeg';
import { buildCutArgs, outputTarget, toLocalPath, type CutOptions } from './args';

export type CutResult = { file: OutputFile; mimeType: string };
export type CutJob = { result: Promise<CutResult>; cancel: () => void };

export const CUT_SUPPORTED = Platform.OS === 'android';

let seq = 0;

function removeQuietly(uri: string) {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // best-effort cleanup
  }
}

/** Last meaningful FFmpeg line, e.g. "Invalid data found when processing input". */
function lastLogLine(log: string): string {
  const lines = log
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return lines[lines.length - 1] ?? '';
}

export function cutAudio(
  inputUri: string,
  inputName: string,
  options: CutOptions,
  onProgress: (fraction: number) => void,
): CutJob {
  const fail = (message: string): CutJob => ({
    result: Promise.reject(new Error(message)),
    cancel: () => {},
  });

  const native = FFmpeg;
  if (!native) {
    return fail(
      CUT_SUPPORTED
        ? 'Audio cutter needs an updated app build.'
        : 'Audio cutter is only available on Android for now.',
    );
  }

  const target = outputTarget(inputName, options.format);
  if (!target) return fail('“Same as source” is not available for this file. Pick M4A or MP3.');

  let args: string[];
  const out = reserveOutputPath(`${baseName(inputName)}-cut${target.ext}`);
  try {
    args = buildCutArgs(toLocalPath(inputUri), toLocalPath(out.uri), options);
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e));
  }

  const jobId = `cut-${Date.now().toString(36)}-${(seq++).toString(36)}`;
  const sub = native.addListener('onProgress', (e) => {
    if (e.jobId === jobId) onProgress(e.progress);
  });

  const result = native
    .runAsync(args, jobId, options.lengthSec)
    .then(({ code, log }) => {
      const file = new File(out.uri);
      if (code !== 0 || !file.exists || file.size === 0) {
        const detail = lastLogLine(log);
        throw new Error(detail ? `FFmpeg failed: ${detail}` : `FFmpeg failed (code ${code}).`);
      }
      return { file: { uri: out.uri, name: out.name, size: file.size }, mimeType: target.mime };
    })
    .catch((e: unknown) => {
      removeQuietly(out.uri);
      throw e;
    })
    .finally(() => sub.remove());

  return { result, cancel: () => native.cancel(jobId) };
}
