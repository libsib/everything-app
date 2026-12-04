import {
  baseName,
  copyToOutput,
  deleteFile,
  IMAGE_MIME,
  transformImage,
  type ImageOutputFormat,
  type OutputFile,
} from '@/core/media';
import { parseJpegExif, sensitiveFields, type ImageKind } from '@everything/media/image/exif';

import { readHead, type MetaPhoto } from './photos';

export type CleanedFile = OutputFile & {
  /** Hidden-data groups still found in the output (should be empty). */
  leftover: string[];
};

export type CleanResult = { files: CleanedFile[]; mimeType: string };

const EXT: Record<ImageOutputFormat, string> = { jpeg: '.jpg', png: '.png', webp: '.webp' };

/** Keep PNG/WebP as they are; everything else (JPEG, HEIC, …) becomes JPEG. */
function outputFormat(kind: ImageKind): ImageOutputFormat {
  return kind === 'png' || kind === 'webp' ? kind : 'jpeg';
}

/**
 * Re-encodes each photo. Decoding applies the EXIF orientation to the pixels and the
 * encoder writes none of the original metadata, so EXIF/GPS are dropped while the
 * image stays upright. Each output is re-read to confirm nothing sensitive is left.
 */
export async function removeMetadata(
  photos: readonly { photo: MetaPhoto; kind: ImageKind }[],
  onProgress: (fraction: number) => void,
): Promise<CleanResult> {
  const files: CleanedFile[] = [];
  const formats = new Set<ImageOutputFormat>();

  for (const [i, { photo, kind }] of photos.entries()) {
    const format = outputFormat(kind);
    formats.add(format);
    const res = await transformImage(photo.uri, {
      format,
      quality: format === 'jpeg' ? 0.95 : 1,
    });
    try {
      const out = await copyToOutput(res.uri, `${baseName(photo.name)}-clean${EXT[format]}`);
      const leftover = format === 'jpeg' ? sensitiveFields(parseJpegExif(readHead(out.uri))) : [];
      files.push({ ...out, leftover });
    } finally {
      deleteFile(res.uri);
    }
    onProgress((i + 1) / photos.length);
  }

  // OutputCard takes one MIME type for sharing; fall back to a generic image type.
  const [only] = formats;
  return { files, mimeType: formats.size === 1 && only ? IMAGE_MIME[only] : 'image/*' };
}
