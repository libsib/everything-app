import {
  COMPRESS_KIND_LABEL,
  detectCompressKind,
  type CompressKind,
} from '@everything/media/compress-hub';

export type { CompressKind };

/** Compress tool for each kind. Routes, not imports: features stay isolated. */
export const COMPRESS_ROUTE = {
  video: '/tools/video-compress',
  pdf: '/tools/pdf-compress',
  image: '/tools/image-convert',
  audio: '/tools/audio-compress',
} as const;

export const KIND_LABEL = COMPRESS_KIND_LABEL;

/** Works out which compressor fits a file, from its MIME type or else its extension. */
export const detectKind = detectCompressKind;
