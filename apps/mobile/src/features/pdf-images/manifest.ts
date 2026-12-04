import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'pdf-images',
  title: 'Extract images from PDF',
  description: 'Save the original photos inside a PDF',
  category: 'pdf',
  icon: 'image-multiple-outline',
  keywords: ['extract', 'photos', 'pictures', 'jpg', 'png', 'embedded', 'original', 'rip'],
  href: '/tools/pdf-images',
};
