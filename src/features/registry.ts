/**
 * The one place that knows about every feature.
 * Adding a feature = create src/features/<name>/ + a route file + one line here.
 */
import type { ToolManifest } from '@/core/types/tool';

import { manifest as audioCompress } from './audio-compress';
import { manifest as audioExtract } from './audio-extract';
import { manifest as imageConvert } from './image-convert';
import { manifest as imagesToPdf } from './images-to-pdf';
import { manifest as pdfCompress } from './pdf-compress';
import { manifest as pdfMerge } from './pdf-merge';
import { manifest as pdfOrganize } from './pdf-organize';
import { manifest as pdfRotate } from './pdf-rotate';
import { manifest as pdfSplit } from './pdf-split';
import { manifest as pdfToImages } from './pdf-to-images';
import { manifest as videoCompress } from './video-compress';
import { manifest as videoDownload } from './video-download';
import { manifest as videoTrim } from './video-trim';

export const TOOLS: readonly ToolManifest[] = [
  videoCompress,
  videoTrim,
  videoDownload,
  pdfMerge,
  pdfSplit,
  pdfToImages,
  pdfRotate,
  pdfOrganize,
  imagesToPdf,
  pdfCompress,
  imageConvert,
  audioExtract,
  audioCompress,
];
