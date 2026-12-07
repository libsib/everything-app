import { getTool } from '@everything/catalog';

import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  ...getTool('markdown-to-pdf'),
  href: '/tools/markdown-to-pdf',
};
