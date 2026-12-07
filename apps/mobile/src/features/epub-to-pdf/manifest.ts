import { getTool } from '@everything/catalog';

import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = { ...getTool('epub-to-pdf'), href: '/tools/epub-to-pdf' };
