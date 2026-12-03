import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'pdf-protect',
  title: 'Lock / unlock PDF',
  description: 'Add or remove a PDF password',
  category: 'pdf',
  icon: 'file-lock-outline',
  keywords: ['password', 'protect', 'encrypt', 'decrypt', 'unlock', 'secure', 'remove password'],
  href: '/tools/pdf-protect',
};
