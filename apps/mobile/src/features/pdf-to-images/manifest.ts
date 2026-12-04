import { getTool } from '@everything/catalog';

import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = { ...getTool('pdf-to-images'), href: '/tools/pdf-to-images' };
