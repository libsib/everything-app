import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'video-download',
  title: 'Download video',
  description: 'Save YouTube & web videos',
  category: 'video',
  icon: 'download-outline',
  keywords: ['mp4', 'yt-dlp', 'youtube', 'yt', 'url', 'link', 'clip'],
  href: '/tools/video-download',
};
