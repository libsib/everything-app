import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'audio-extract',
  title: 'Extract audio',
  description: 'Pull audio out of a video',
  category: 'audio',
  icon: 'music-note-outline',
  keywords: ['mp3', 'm4a', 'wav', 'aac', 'rip', 'soundtrack', 'video to audio'],
  href: '/tools/audio-extract',
};
