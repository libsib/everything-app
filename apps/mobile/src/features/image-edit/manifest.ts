import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'image-edit',
  title: 'Crop & rotate',
  description: 'Rotate, flip or crop a photo to a ratio',
  category: 'image',
  icon: 'crop-rotate',
  keywords: [
    'crop',
    'rotate',
    'flip',
    'mirror',
    'square',
    'instagram',
    'aspect ratio',
    'portrait',
    'landscape',
    'photo',
    'exif',
  ],
  href: '/tools/image-edit',
};
