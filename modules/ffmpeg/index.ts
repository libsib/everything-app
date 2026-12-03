import { NativeModule, requireOptionalNativeModule } from 'expo';

/** Exit code plus the last ~20 lines FFmpeg printed (stderr merged into stdout). */
export type FFmpegResult = { code: number; log: string };

export type FFmpegProgressEvent = { jobId: string; progress: number };

declare class FFmpegNativeModule extends NativeModule<{
  onProgress: (event: FFmpegProgressEvent) => void;
}> {
  /**
   * Runs `ffmpeg <args>`. File arguments must be plain local paths (no file:// or content://).
   * `durationSec` is the expected output length, used to turn `time=` into 0–1 progress.
   * Resolves for any exit code; rejects with ERR_CANCELLED after cancel(jobId).
   */
  runAsync(args: string[], jobId: string, durationSec: number): Promise<FFmpegResult>;
  cancel(jobId: string): void;
}

/** null on iOS / builds without the module. */
export default requireOptionalNativeModule<FFmpegNativeModule>('FFmpeg');
