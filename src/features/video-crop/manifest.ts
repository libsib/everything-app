import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'video-crop',
  title: 'Crop & rotate',
  description: 'Reframe to 9:16, 1:1, 4:5 or 16:9, rotate and flip',
  category: 'video',
  icon: 'crop-rotate',
  keywords: [
    'crop',
    'rotate',
    'flip',
    'mirror',
    'aspect',
    '9:16',
    '1:1',
    '4:5',
    '16:9',
    'reels',
    'shorts',
    'status',
    'square',
    'portrait',
    'landscape',
    'blur',
    'mp4',
  ],
  href: '/tools/video-crop',
};
