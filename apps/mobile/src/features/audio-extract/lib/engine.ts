/**
 * The ONLY file in src/ that talks to the local audio-extract Expo module.
 */
import { baseName, reserveOutputPath, type OutputFile } from '@/core/media';

import AudioExtract, { type AudioFormat } from '../../../../modules/audio-extract';
import { FORMAT_META } from './formats';

export type ExtractedAudio = {
  file: OutputFile;
  durationMs: number;
  format: AudioFormat;
  method: 'copy' | 'transcode';
};

export type ExtractJob = {
  result: Promise<ExtractedAudio>;
  cancel: () => void;
};

let seq = 0;

export function extractAudioFromVideo(
  inputUri: string,
  inputName: string,
  format: AudioFormat,
  onProgress: (fraction: number) => void,
): ExtractJob {
  const native = AudioExtract;
  if (!native) {
    return {
      result: Promise.reject(
        new Error(
          'Audio extraction needs an updated native build (rebuild with `bun run android` or `bun run build:apk`).',
        ),
      ),
      cancel: () => {},
    };
  }

  const jobId = `ax-${Date.now().toString(36)}-${(seq++).toString(36)}`;
  const target = reserveOutputPath(`${baseName(inputName)}${FORMAT_META[format].ext}`);

  const sub = native.addListener('onProgress', (event) => {
    if (event.jobId === jobId) onProgress(event.progress);
  });

  const result = native
    .extractAsync(inputUri, target.uri, format, jobId)
    .then((res) => ({
      file: { uri: res.uri, name: target.name, size: res.size },
      durationMs: res.durationMs,
      format: res.format,
      method: res.method,
    }))
    .finally(() => {
      sub.remove();
    });

  return {
    result,
    cancel: () => native.cancel(jobId),
  };
}
