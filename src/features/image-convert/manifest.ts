import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'image-convert',
  title: 'Compress & convert',
  description: 'Resize, compress or convert images',
  category: 'image',
  icon: 'image-edit-outline',
  keywords: ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'photo', 'shrink', 'dimension'],
  href: '/tools/image-convert',
};
