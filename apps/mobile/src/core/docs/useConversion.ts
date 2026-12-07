import { useCallback, useMemo, useRef, useState } from 'react';
import type { Orientation, PageSize, TextSize } from '@everything/docs/to-pdf';

import type { OutputFile } from '../media/output';
import { useTask } from '../utils/useTask';
import { yieldToUi } from './load';

export type PdfOutput = {
  file: OutputFile;
  pages: number;
  replaced: number;
  skippedImages: number;
};

export type ConvertContext = {
  signal: { aborted: boolean };
  /** Reports progress, then yields so the progress bar and Cancel button stay live. */
  onProgress: (fraction: number) => Promise<void>;
};

export const PAGE_SIZES = [
  { value: 'a4', label: 'A4' },
  { value: 'letter', label: 'Letter' },
] as const satisfies readonly { value: PageSize; label: string }[];

export const TEXT_SIZES = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
] as const satisfies readonly { value: TextSize; label: string }[];

export const ORIENTATIONS = [
  { value: 'portrait', label: 'Portrait' },
  { value: 'landscape', label: 'Landscape' },
] as const satisfies readonly { value: Orientation; label: string }[];

/** One cancellable document → PDF job with progress. */
export function useConversion() {
  const task = useTask<PdfOutput>();
  const [progress, setProgress] = useState(0);
  const signal = useRef({ aborted: false });
  const { run: runTask, reset } = task;

  const run = useCallback(
    (job: (ctx: ConvertContext) => Promise<PdfOutput>) => {
      signal.current.aborted = true;
      const s = { aborted: false };
      signal.current = s;
      setProgress(0);
      void runTask(async () => {
        await yieldToUi();
        return job({
          signal: s,
          onProgress: async (f) => {
            if (!s.aborted) setProgress(f);
            await yieldToUi();
          },
        });
      });
    },
    [runTask],
  );

  const cancel = useCallback(() => {
    signal.current.aborted = true;
    reset();
  }, [reset]);

  return useMemo(
    () => ({
      state: task.state,
      busy: task.state.status === 'running',
      progress,
      run,
      cancel,
      reset,
    }),
    [task.state, progress, run, cancel, reset],
  );
}
