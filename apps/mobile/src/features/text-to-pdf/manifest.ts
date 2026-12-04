import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'text-to-pdf',
  title: 'Text to PDF',
  description: 'Turn notes or a .txt file into a PDF',
  category: 'pdf',
  icon: 'file-document-edit-outline',
  keywords: ['txt', 'notes', 'text', 'document', 'write', 'convert', 'type', 'paste', 'letter'],
  href: '/tools/text-to-pdf',
};
