/**
 * The one place that knows about every feature.
 * Adding a feature = create src/features/<name>/ + a route file + one line here.
 */
import type { ToolManifest } from '@/core/types/tool';

import { manifest as videoCompress } from './video-compress';

export const TOOLS: readonly ToolManifest[] = [
  videoCompress,
  // Planned — shown as "Soon" until they have a href.
  { id: 'pdf-merge', title: 'Merge PDFs', description: 'Combine PDFs into one', category: 'pdf' },
  {
    id: 'audio-extract',
    title: 'Extract audio',
    description: 'Pull audio out of a video',
    category: 'audio',
  },
];
