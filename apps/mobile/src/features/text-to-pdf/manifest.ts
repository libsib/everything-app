import { getTool } from '@everything/catalog';

import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = { ...getTool('text-to-pdf'), href: '/tools/text-to-pdf' };
