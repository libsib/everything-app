import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'pdf-to-images',
  title: 'PDF to images',
  description: 'Save PDF pages as JPEG or PNG',
  category: 'pdf',
  icon: 'file-export-outline',
  href: '/tools/pdf-to-images',
};
