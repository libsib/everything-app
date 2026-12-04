import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'video-speed',
  title: 'Speed & mute',
  description: 'Change playback speed, mute audio or reverse',
  category: 'video',
  icon: 'speedometer',
  keywords: ['speed', 'slow', 'fast', 'mute', 'silent', 'reverse', '0.5x', '2x', '4x', 'mp4'],
  href: '/tools/video-speed',
};
