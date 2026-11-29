/**
 * The one place that knows about every feature.
 * Adding a feature = create src/features/<name>/ + a route file + one line here.
 */
import type { ToolManifest } from '@/core/types/tool';

import { manifest as imagesToPdf } from './images-to-pdf';
import { manifest as pdfCompress } from './pdf-compress';
import { manifest as pdfMerge } from './pdf-merge';
import { manifest as pdfSplit } from './pdf-split';
import { manifest as videoCompress } from './video-compress';

export const TOOLS: readonly ToolManifest[] = [
  videoCompress,
  pdfMerge,
  pdfSplit,
  imagesToPdf,
  pdfCompress,
  // Planned — shown as "Soon" until they have a href.
  {
    id: 'audio-extract',
    title: 'Extract audio',
    description: 'Pull audio out of a video',
    category: 'audio',
    icon: 'music-note-outline',
  },
];
