import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'doc-scan',
  title: 'Scan document',
  description: 'Scan paper with the camera into a PDF',
  category: 'pdf',
  icon: 'line-scan',
  keywords: [
    'scan',
    'scanner',
    'camera',
    'document',
    'receipt',
    'paper',
    'camscanner',
    'photo to pdf',
  ],
  href: '/tools/doc-scan',
};
