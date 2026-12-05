import { buildVideoMergeArgs, type MergeInput } from '@everything/media/ffmpeg/merge';
import {
  hasAudioStream,
  hasVideoStream,
  parseDurationMs,
  splitInputs,
} from '@everything/media/ffmpeg/probe';
import { parseDisplaySize } from '@everything/media/ffmpeg/video-crop';
import { outputSize, type Resolution } from '@everything/media/video/merge';

import { baseName, mountFiles, outputPath } from '../../../lib/ffmpeg/paths';
import type { PlannedJob } from '../../../lib/ffmpeg/types';

/** The browser encoder is slow: "Match first" stops at 1080p-class frames (1920 long side). */
export const WEB_MAX_LONG_SIDE = 1920;

export type ClipFacts = MergeInput & { width: number; height: number };

/** What FFmpeg's header dump says about each clip. Throws a user-facing error for bad files. */
export function readClips(
  log: string,
  files: readonly File[],
  paths: readonly string[],
): ClipFacts[] {
  return splitInputs(log, files.length).map((part, i) => {
    if (!part || !hasVideoStream(part)) {
      throw new Error(`“${files[i].name}” isn’t a video FFmpeg can read.`);
    }
    const size = parseDisplaySize(part);
    return {
      path: paths[i],
      hasAudio: hasAudioStream(part),
      durationSec: parseDurationMs(part) / 1000,
      width: size?.width ?? 0,
      height: size?.height ?? 0,
    };
  });
}

/**
 * FFmpeg reads every clip's header first (size, length, audio), then joins them: the first
 * clip sets the frame, the others are fitted and padded, silence fills clips without sound.
 */
export function planVideoMerge(
  files: readonly File[],
  resolution: Resolution,
  keepAudio: boolean,
): PlannedJob {
  const { inputs, paths } = mountFiles(files);
  const output = outputPath('mp4');
  return {
    run: {
      inputs,
      probe: true,
      args: (log) => {
        const clips = readClips(log, files, paths);
        const size = outputSize(clips[0], resolution, WEB_MAX_LONG_SIDE);
        const audio = keepAudio && clips.some((c) => c.hasAudio);
        return {
          args: buildVideoMergeArgs(clips, output, { ...size, keepAudio: audio }),
          durationSec: clips.reduce((s, c) => s + c.durationSec, 0) || undefined,
        };
      },
      output,
    },
    name: `${baseName(files[0]?.name ?? 'video')}-merged.mp4`,
    mime: 'video/mp4',
  };
}
