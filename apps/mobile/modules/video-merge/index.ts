import { NativeModule, requireOptionalNativeModule } from 'expo';

export type VideoInfo = {
  durationMs: number;
  /** Displayed size, with the rotation flag already applied. */
  width: number;
  height: number;
  hasAudio: boolean;
};

export type MergeResult = { uri: string; size: number; durationMs: number };

export type MergeProgressEvent = { jobId: string; progress: number };

declare class VideoMergeNativeModule extends NativeModule<{
  onProgress: (event: MergeProgressEvent) => void;
}> {
  getInfoAsync(inputUri: string): Promise<VideoInfo>;
  mergeAsync(
    inputUris: string[],
    outputUri: string,
    width: number,
    height: number,
    keepAudio: boolean,
    jobId: string,
  ): Promise<MergeResult>;
  cancel(jobId: string): void;
}

/** null on iOS / builds without the module. */
export default requireOptionalNativeModule<VideoMergeNativeModule>('VideoMerge');
