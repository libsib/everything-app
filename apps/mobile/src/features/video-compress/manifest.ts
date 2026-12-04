import { getTool } from '@everything/catalog';

import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  ...getTool('video-compress'),
  href: '/tools/video-compress',
};
