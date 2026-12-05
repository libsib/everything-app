/** Where the web compress hub sends each kind of file (detection is in @everything/media). */
import type { CompressKind } from '@everything/media/compress-hub';

import type { WebToolId } from '../../registry';

/**
 * The web compressor for each kind, like the app's hub: photos go to image-convert (resize +
 * quality), PDFs to pdf-compress. Video and audio need FFmpeg, which only the app has for now.
 */
export const WEB_COMPRESSOR: Record<CompressKind, WebToolId | null> = {
  image: 'image-convert',
  pdf: 'pdf-compress',
  video: null,
  audio: null,
};

export const KINDS: readonly { kind: CompressKind; icon: string; formats: string }[] = [
  { kind: 'image', icon: 'image-outline', formats: 'JPEG, PNG, WebP…' },
  { kind: 'pdf', icon: 'file-pdf-box', formats: 'PDF with photos or scans' },
  { kind: 'video', icon: 'video-outline', formats: 'MP4, MOV, MKV, WebM…' },
  { kind: 'audio', icon: 'music-note-outline', formats: 'MP3, M4A, WAV, OGG…' },
];
