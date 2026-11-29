import { NativeModule, requireOptionalNativeModule } from 'expo';

export type AudioFormat = 'm4a' | 'wav';

export type ExtractResult = {
  uri: string;
  size: number;
  durationMs: number;
  format: AudioFormat;
  method: 'copy' | 'transcode';
};

export type ExtractProgressEvent = {
  jobId: string;
  progress: number;
};

declare class AudioExtractNativeModule extends NativeModule<{
  onProgress: (event: ExtractProgressEvent) => void;
}> {
  extractAsync(
    inputUri: string,
    outputUri: string,
    format: AudioFormat,
    jobId: string,
  ): Promise<ExtractResult>;
  cancel(jobId: string): void;
}

export default requireOptionalNativeModule<AudioExtractNativeModule>('AudioExtract');
