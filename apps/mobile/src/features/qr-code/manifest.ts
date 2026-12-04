import { getTool } from '@everything/catalog';

import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = { ...getTool('qr-code'), href: '/tools/qr-code' };
