import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'pdf-rotate',
  title: 'Rotate PDF',
  description: 'Rotate individual or all pages',
  category: 'pdf',
  icon: 'rotate-right',
  keywords: ['turn', 'flip', 'orientation', '90', '180', 'landscape', 'portrait'],
  href: '/tools/pdf-rotate',
};
