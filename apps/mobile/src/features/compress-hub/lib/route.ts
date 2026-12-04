export type CompressKind = 'video' | 'pdf' | 'image' | 'audio';

/** Compress tool for each kind. Routes, not imports: features stay isolated. */
export const COMPRESS_ROUTE = {
  video: '/tools/video-compress',
  pdf: '/tools/pdf-compress',
  image: '/tools/image-convert',
  audio: '/tools/audio-compress',
} as const;

export const KIND_LABEL: Record<CompressKind, string> = {
  video: 'Compress video',
  pdf: 'Compress PDF',
  image: 'Compress image',
  audio: 'Compress audio',
};

const EXT_KIND: Record<string, CompressKind> = {
  pdf: 'pdf',
  mp4: 'video',
  mov: 'video',
  m4v: 'video',
  mkv: 'video',
  webm: 'video',
  '3gp': 'video',
  avi: 'video',
  jpg: 'image',
  jpeg: 'image',
  png: 'image',
  webp: 'image',
  heic: 'image',
  heif: 'image',
  gif: 'image',
  bmp: 'image',
  mp3: 'audio',
  m4a: 'audio',
  aac: 'audio',
  wav: 'audio',
  ogg: 'audio',
  opus: 'audio',
  flac: 'audio',
  amr: 'audio',
};

/** Works out which compressor fits a file, from its MIME type or else its extension. */
export function detectKind(name: string, mimeType?: string | null): CompressKind | null {
  const mime = (mimeType ?? '').toLowerCase();
  if (mime === 'application/pdf') return 'pdf';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('audio/')) return 'audio';
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? (EXT_KIND[name.slice(dot + 1).toLowerCase()] ?? null) : null;
}
