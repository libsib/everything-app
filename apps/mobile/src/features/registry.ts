/**
 * The one place that knows about every feature.
 * Adding a feature = a catalog entry in packages/catalog + src/features/<name>/ + a route
 * file + one line here (keep the catalog's order).
 */
import type { ToolManifest } from '@/core/types/tool';

import { manifest as audioCompress } from './audio-compress';
import { manifest as audioConvert } from './audio-convert';
import { manifest as audioCut } from './audio-cut';
import { manifest as audioExtract } from './audio-extract';
import { manifest as audioVolume } from './audio-volume';
import { manifest as calculators } from './calculators';
import { manifest as comicToPdf } from './comic-to-pdf';
import { manifest as compressHub } from './compress-hub';
import { manifest as compressTarget } from './compress-target';
import { manifest as currencyConvert } from './currency-convert';
import { manifest as docScan } from './doc-scan';
import { manifest as docViewer } from './doc-viewer';
import { manifest as ebookReader } from './ebook-reader';
import { manifest as epubToPdf } from './epub-to-pdf';
import { manifest as excelToPdf } from './excel-to-pdf';
import { manifest as fileEncrypt } from './file-encrypt';
import { manifest as imageCollage } from './image-collage';
import { manifest as imageCompress } from './image-compress';
import { manifest as imageConvert } from './image-convert';
import { manifest as imageEdit } from './image-edit';
import { manifest as imageMetadata } from './image-metadata';
import { manifest as imagePresets } from './image-presets';
import { manifest as imageResize } from './image-resize';
import { manifest as imageToText } from './image-to-text';
import { manifest as imagesToPdf } from './images-to-pdf';
import { manifest as markdownToPdf } from './markdown-to-pdf';
import { manifest as pdfCompress } from './pdf-compress';
import { manifest as pdfEdit } from './pdf-edit';
import { manifest as pdfForms } from './pdf-forms';
import { manifest as pdfImages } from './pdf-images';
import { manifest as pdfMerge } from './pdf-merge';
import { manifest as pdfOrganize } from './pdf-organize';
import { manifest as pdfProtect } from './pdf-protect';
import { manifest as pdfRotate } from './pdf-rotate';
import { manifest as pdfSplit } from './pdf-split';
import { manifest as pdfStamp } from './pdf-stamp';
import { manifest as pdfSign } from './pdf-sign';
import { manifest as pdfToImages } from './pdf-to-images';
import { manifest as pdfToText } from './pdf-to-text';
import { manifest as pdfViewer } from './pdf-viewer';
import { manifest as qrCode } from './qr-code';
import { manifest as sheetViewer } from './sheet-viewer';
import { manifest as textCompare } from './text-compare';
import { manifest as textToPdf } from './text-to-pdf';
import { manifest as unitConvert } from './unit-convert';
import { manifest as textTools } from './text-tools';
import { manifest as videoCompress } from './video-compress';
import { manifest as videoCrop } from './video-crop';
import { manifest as videoDownload } from './video-download';
import { manifest as videoFrame } from './video-frame';
import { manifest as videoGif } from './video-gif';
import { manifest as videoMerge } from './video-merge';
import { manifest as videoSpeed } from './video-speed';
import { manifest as videoToMp3 } from './video-to-mp3';
import { manifest as videoTrim } from './video-trim';
import { manifest as voiceRecorder } from './voice-recorder';
import { manifest as wordToPdf } from './word-to-pdf';
import { manifest as zipTools } from './zip-tools';

export const TOOLS: readonly ToolManifest[] = [
  compressHub,
  compressTarget,
  qrCode,
  unitConvert,
  currencyConvert,
  calculators,
  zipTools,
  fileEncrypt,
  textTools,
  textCompare,
  videoCompress,
  videoTrim,
  videoMerge,
  videoSpeed,
  videoCrop,
  videoFrame,
  videoGif,
  videoDownload,
  pdfViewer,
  ebookReader,
  docViewer,
  sheetViewer,
  excelToPdf,
  wordToPdf,
  epubToPdf,
  markdownToPdf,
  comicToPdf,
  pdfMerge,
  pdfSplit,
  pdfToImages,
  pdfImages,
  pdfToText,
  pdfRotate,
  pdfOrganize,
  docScan,
  imagesToPdf,
  textToPdf,
  pdfCompress,
  pdfStamp,
  pdfEdit,
  pdfSign,
  pdfForms,
  pdfProtect,
  imageConvert,
  imageCompress,
  imageResize,
  imagePresets,
  imageMetadata,
  imageEdit,
  imageCollage,
  imageToText,
  voiceRecorder,
  audioExtract,
  videoToMp3,
  audioCompress,
  audioCut,
  audioConvert,
  audioVolume,
];
