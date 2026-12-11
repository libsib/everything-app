/** Job and result shapes shared by the page and the two compress-target workers. */
import type { RasterizedPageInput } from '@everything/pdf/compress/presets';

import type { NeedsPassword } from '../../../lib/pdf';

export type TargetJob = { file: File; targetBytes: number; password?: string };

export type PdfTargetJob =
  | ({ kind?: 'optimize' } & TargetJob)
  | {
      kind: 'build-raster';
      fileName: string;
      beforeBytes: number;
      targetBytes: number;
      pages: RasterizedPageInput[];
    };

export type TargetDone = {
  kind: 'done';
  /** Null when the file couldn't be made any smaller. */
  output: { name: string; blob: Blob } | null;
  beforeBytes: number;
  afterBytes: number;
  targetBytes: number;
  hitTarget: boolean;
  /** Why the target was missed (or how it was compressed). */
  note?: string;
};

export type TargetResult = TargetDone | NeedsPassword;
