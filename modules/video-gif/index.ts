import { NativeModule, requireOptionalNativeModule } from 'expo';

export type GifOptions = {
  startSec: number;
  durationSec: number;
  /** Output width in px; height keeps the aspect ratio. */
  width: number;
  fps: number;
};

export type GifResult = { uri: string; size: number };

export type GifProgressEvent = { jobId: string; progress: number };

declare class VideoGifNativeModule extends NativeModule<{
  onProgress: (event: GifProgressEvent) => void;
}> {
  toGifAsync(
    inputUri: string,
    outputUri: string,
    options: GifOptions,
    jobId: string,
  ): Promise<GifResult>;
  cancel(jobId: string): void;
}

/** null on iOS / builds without the module. */
export default requireOptionalNativeModule<VideoGifNativeModule>('VideoGif');
