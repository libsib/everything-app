/**
 * The ONLY file in src/ that talks to the local yt-dlp Expo module.
 */
import { Platform } from 'react-native';

import { outputDirUri, type OutputFile } from '@/core/media';

import YtDlp, {
  type DownloadPreset,
  type YtUpdateStatus,
  type YtVideoInfo,
} from '../../../../modules/yt-dlp';

export type { DownloadPreset, YtUpdateStatus, YtVideoInfo };

export type DownloadedMedia = {
  file: OutputFile;
  mimeType: string;
};

export type DownloadProgress = {
  fraction: number;
  etaSec: number;
  line: string;
};

export type DownloadJob = {
  result: Promise<DownloadedMedia>;
  cancel: () => void;
};

export const isDownloaderSupported = Platform.OS === 'android' && Boolean(YtDlp);

let seq = 0;

function unavailableError(): Error {
  if (Platform.OS !== 'android') {
    return new Error('yt-dlp downloads are currently supported on Android only.');
  }
  return new Error(
    'Video downloader needs an updated Android native build (rebuild with `bun run android` or `bun run build:apk`).',
  );
}

export async function fetchVideoInfo(url: string): Promise<YtVideoInfo> {
  if (!YtDlp) throw unavailableError();
  return YtDlp.getInfoAsync(url);
}

export function startVideoDownload(
  url: string,
  preset: DownloadPreset,
  onProgress: (p: DownloadProgress) => void,
): DownloadJob {
  const native = YtDlp;
  if (!native) {
    return { result: Promise.reject(unavailableError()), cancel: () => {} };
  }

  const jobId = `yt-${Date.now().toString(36)}-${(seq++).toString(36)}`;
  const sub = native.addListener('onProgress', (event) => {
    if (event.jobId === jobId) {
      onProgress({ fraction: event.progress, etaSec: event.etaSec, line: event.line });
    }
  });

  const result = native
    .downloadAsync(url, outputDirUri(), preset, jobId)
    .then((res) => ({
      file: { uri: res.uri, name: res.name, size: res.size },
      mimeType: res.mimeType,
    }))
    .finally(() => {
      sub.remove();
    });

  return {
    result,
    cancel: () => native.cancel(jobId),
  };
}

export async function updateYtDlpEngine(): Promise<YtUpdateStatus> {
  if (!YtDlp) throw unavailableError();
  return YtDlp.updateAsync();
}
