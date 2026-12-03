import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'pdf-merge',
  title: 'Merge PDFs',
  description: 'Combine PDFs into one',
  category: 'pdf',
  icon: 'file-multiple-outline',
  keywords: ['join', 'combine', 'concat', 'append', 'binder'],
  href: '/tools/pdf-merge',
};
