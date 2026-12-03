import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'pdf-split',
  title: 'Split PDF',
  description: 'Extract, remove or split pages',
  category: 'pdf',
  icon: 'file-document-multiple-outline',
  keywords: ['cut', 'slice', 'pages', 'delete', 'extract', 'separate'],
  href: '/tools/pdf-split',
};
