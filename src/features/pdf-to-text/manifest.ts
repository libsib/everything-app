import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'pdf-to-text',
  title: 'PDF to text',
  description: 'Copy or export text from PDFs or scans',
  category: 'pdf',
  icon: 'file-document-edit-outline',
  keywords: ['text', 'extract', 'copy', 'txt', 'ocr', 'read', 'searchable', 'scan'],
  href: '/tools/pdf-to-text',
};
