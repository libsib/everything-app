import { NativeModule, requireOptionalNativeModule } from 'expo';

export type DownloadPreset = 'best' | '1080' | '720' | '480' | 'audio';

export type YtVideoInfo = {
  title: string;
  uploader: string;
  durationSec: number;
  thumbnail: string;
};

export type YtDownloadResult = {
  uri: string;
  name: string;
  size: number;
  mimeType: string;
};

export type YtProgressEvent = {
  jobId: string;
  progress: number;
  etaSec: number;
  line: string;
};

export type YtUpdateStatus = 'done' | 'already_up_to_date';

declare class YtDlpNativeModule extends NativeModule<{
  onProgress: (event: YtProgressEvent) => void;
}> {
  getInfoAsync(url: string): Promise<YtVideoInfo>;
  downloadAsync(
    url: string,
    outputDirUri: string,
    preset: DownloadPreset,
    jobId: string,
  ): Promise<YtDownloadResult>;
  cancel(jobId: string): void;
  updateAsync(): Promise<YtUpdateStatus>;
}

export default requireOptionalNativeModule<YtDlpNativeModule>('YtDlp');
