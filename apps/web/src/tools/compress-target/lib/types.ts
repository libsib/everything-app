/** Job and result shapes shared by the page and the two compress-target workers. */
import type { NeedsPassword } from '../../../lib/pdf';

export type TargetJob = { file: File; targetBytes: number; password?: string };

export type TargetDone = {
  kind: 'done';
  /** Null when the file couldn't be made any smaller. */
  output: { name: string; blob: Blob } | null;
  beforeBytes: number;
  afterBytes: number;
  targetBytes: number;
  hitTarget: boolean;
  /** Why the target was missed (worded like the app). */
  note?: string;
};

export type TargetResult = TargetDone | NeedsPassword;
