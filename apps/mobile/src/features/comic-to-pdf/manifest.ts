import { getTool } from '@everything/catalog';

import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = { ...getTool('comic-to-pdf'), href: '/tools/comic-to-pdf' };
