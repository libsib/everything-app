import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'image-metadata',
  title: 'Photo info & privacy',
  description: 'See hidden photo data and remove it',
  category: 'image',
  icon: 'image-search-outline',
  keywords: [
    'exif',
    'metadata',
    'gps',
    'location',
    'remove location',
    'privacy',
    'photo info',
    'camera details',
  ],
  href: '/tools/image-metadata',
};
