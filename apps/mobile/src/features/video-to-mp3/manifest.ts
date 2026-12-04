import { getTool } from '@everything/catalog';

import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = { ...getTool('video-to-mp3'), href: '/tools/video-to-mp3' };
