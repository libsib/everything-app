import type { DownloadPreset } from '../../../../modules/yt-dlp';

export type { DownloadPreset };

export const PRESET_OPTIONS: readonly { value: DownloadPreset; label: string; hint?: string }[] = [
  { value: 'best', label: 'Best', hint: 'Highest MP4' },
  { value: '1080', label: '1080p' },
  { value: '720', label: '720p' },
  { value: '480', label: '480p' },
  { value: 'audio', label: 'Audio', hint: 'M4A' },
];
