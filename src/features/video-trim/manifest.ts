import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'video-trim',
  title: 'Cut clip',
  description: 'Trim a video on a timeline',
  category: 'video',
  icon: 'content-cut',
  keywords: ['crop', 'cut', 'clip', 'trimmer', 'shorten', 'mp4', 'start', 'end'],
  href: '/tools/video-trim',
};
