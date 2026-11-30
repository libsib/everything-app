import { NativeModule, requireOptionalNativeModule } from 'expo';

export type TrimResult = {
  uri: string;
  size: number;
  durationMs: number;
};

export type TrimProgressEvent = {
  jobId: string;
  progress: number;
};

declare class VideoTrimNativeModule extends NativeModule<{
  onProgress: (event: TrimProgressEvent) => void;
}> {
  getThumbnailsAsync(inputUri: string, count: number, maxWidth: number): Promise<string[]>;
  trimAsync(
    inputUri: string,
    outputUri: string,
    startMs: number,
    endMs: number,
    includeAudio: boolean,
    jobId: string,
  ): Promise<TrimResult>;
  cancel(jobId: string): void;
}

export default requireOptionalNativeModule<VideoTrimNativeModule>('VideoTrim');
