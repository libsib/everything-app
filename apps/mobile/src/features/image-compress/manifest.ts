import { getTool } from '@everything/catalog';

import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  ...getTool('image-compress'),
  href: '/tools/image-compress',
};
