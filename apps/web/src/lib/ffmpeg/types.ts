/** Types shared by the FFmpeg engine and the tools' pure command planners (bun-testable). */

export type EngineInput = {
  /** Name inside `/in` (see `inputName`). */
  name: string;
  data: Blob;
};

export type EngineStage = 'engine' | 'probe' | 'measure' | 'work';

export type EngineProgress = { stage: EngineStage; progress: number | null };

export type EngineRun = {
  inputs: readonly EngineInput[];
  /**
   * Builds the FFmpeg command. With `probe: true` it gets FFmpeg's header dump of every
   * input first (streams, durations), e.g. to check for an audio track. It may also return
   * the expected output length once the probe has told it, and may throw a user-facing error.
   */
  args: (
    probeLog: string,
    measureLog?: string,
  ) => string[] | { args: string[]; durationSec?: number };
  probe?: boolean;
  /**
   * An analysis pass run before the real one (e.g. loudnorm's loudness measurement): the
   * command, or null to skip it. Its log goes to `args` as `measureLog`; its output is
   * not kept (use a null muxer).
   */
  measure?: (probeLog: string) => string[] | null;
  /** Output path under `/out`. */
  output: string;
  /** Expected output length in seconds, for an accurate progress bar. */
  durationSec?: number;
  /** Turns a failed run's log into a message (defaults to `errorFromLog`). */
  formatError?: (code: number, log: string) => string;
};

/** A planned job: the engine run plus what to call and label the output. */
export type PlannedJob = { run: EngineRun; name: string; mime: string };

export type MediaOutput = { blob: Blob; name: string };

/** Wraps the output bytes as a downloadable Blob with the planned name and type. */
export function toOutput(
  plan: Pick<PlannedJob, 'name' | 'mime'>,
  bytes: Uint8Array<ArrayBuffer>,
): MediaOutput {
  return { blob: new Blob([bytes], { type: plan.mime }), name: plan.name };
}
