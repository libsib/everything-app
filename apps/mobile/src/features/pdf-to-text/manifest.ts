import { getTool } from '@everything/catalog';

import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = { ...getTool('pdf-to-text'), href: '/tools/pdf-to-text' };
