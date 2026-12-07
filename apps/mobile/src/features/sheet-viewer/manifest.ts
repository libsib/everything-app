import { getTool } from '@everything/catalog';

import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = { ...getTool('sheet-viewer'), href: '/tools/sheet-viewer' };
