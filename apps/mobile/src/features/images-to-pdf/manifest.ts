import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'images-to-pdf',
  title: 'Images to PDF',
  description: 'Turn photos and scans into a PDF',
  category: 'pdf',
  icon: 'file-image-outline',
  keywords: ['jpg', 'jpeg', 'png', 'heic', 'photo', 'scan', 'a4', 'document'],
  href: '/tools/images-to-pdf',
};
