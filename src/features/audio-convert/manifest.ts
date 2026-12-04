import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'audio-convert',
  title: 'Audio converter & merge',
  description: 'Convert audio to MP3, M4A, WAV or OGG, or join files into one',
  category: 'audio',
  icon: 'swap-horizontal',
  keywords: [
    'convert audio',
    'mp3',
    'm4a',
    'aac',
    'wav',
    'ogg',
    'opus',
    'flac',
    'merge audio',
    'join',
    'combine',
    'concat',
    'crossfade',
    'bitrate',
    'mono',
  ],
  href: '/tools/audio-convert',
};
