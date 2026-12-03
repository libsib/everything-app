import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'zip-tools',
  title: 'Zip & unzip',
  description: 'Bundle files into a .zip or open one',
  category: 'general',
  icon: 'folder-zip-outline',
  keywords: ['zip', 'unzip', 'archive', 'extract', 'compress files', 'rar'],
  href: '/tools/zip-tools',
};
