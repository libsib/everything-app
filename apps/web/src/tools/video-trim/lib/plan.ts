import {
  buildTrimArgs,
  clipLengthSec,
  trimTarget,
  type TrimOptions,
} from '@everything/media/ffmpeg/trim';

import { baseName, mountFiles, outputPath } from '../../../lib/ffmpeg/paths';
import type { PlannedJob } from '../../../lib/ffmpeg/types';

export function planTrim(file: File, o: TrimOptions): PlannedJob {
  const { inputs, paths } = mountFiles([file]);
  const target = trimTarget(file.name, o.mode);
  const output = outputPath(target.ext);
  return {
    run: {
      inputs,
      args: () => buildTrimArgs(paths[0], output, o),
      output,
      durationSec: clipLengthSec(o),
    },
    name: `${baseName(file.name)}-clip${target.ext}`,
    mime: target.mime,
  };
}
