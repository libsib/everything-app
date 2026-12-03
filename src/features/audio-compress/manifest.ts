import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'audio-compress',
  title: 'Compress audio',
  description: 'Shrink MP3, M4A or WAV audio files',
  category: 'audio',
  icon: 'tune',
  keywords: ['shrink', 'size', 'bitrate', 'voice', 'podcast', 'mp3', 'm4a', 'wav'],
  href: '/tools/audio-compress',
};
