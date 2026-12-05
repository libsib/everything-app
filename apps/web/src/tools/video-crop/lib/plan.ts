import {
  buildCropArgs,
  outputSuffix,
  planFrame,
  type CropOptions,
  type FramePlan,
  type Size,
} from '@everything/media/ffmpeg/video-crop';

import { baseName, isMp4Family, mountFiles, outputPath } from '../../../lib/ffmpeg/paths';
import type { PlannedJob } from '../../../lib/ffmpeg/types';

/**
 * `display` is the upright size the browser reports (it applies rotation metadata like
 * FFmpeg's autorotate). Audio is copied for MP4/MOV sources and re-encoded to AAC otherwise
 * (e.g. WebM's Opus/Vorbis doesn't always fit MP4).
 */
export function planCrop(
  file: File,
  display: Size,
  o: CropOptions,
  durationSec?: number,
): PlannedJob & { frame: FramePlan } {
  const frame = planFrame(display, o);
  const { inputs, paths } = mountFiles([file]);
  const output = outputPath('mp4');
  const audio = isMp4Family(file.name) ? 'copy' : 'aac';
  return {
    frame,
    run: {
      inputs,
      args: () => buildCropArgs(paths[0], output, frame, o, audio),
      output,
      durationSec,
    },
    name: `${baseName(file.name)}${outputSuffix(o)}.mp4`,
    mime: 'video/mp4',
  };
}
