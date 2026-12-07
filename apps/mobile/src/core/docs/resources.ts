/**
 * Document images on the device. React Native's Image needs a uri, so a resource is written to a
 * cache file the first time a block shows it (lighter than base64 data uris for big pictures).
 */
import { Directory, File, Paths } from 'expo-file-system';
import { useEffect, useMemo } from 'react';
import type { Doc, Resource } from '@everything/docs';

import { deleteFile } from '../media/files';
import { transformImage } from '../media/image';

export const DOC_RES_CACHE_DIR = 'doc-res';

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/bmp': 'bmp',
};

const extOf = (mime: string) => EXT[mime] ?? 'img';

let seq = 0;

export type ResourceFiles = {
  /** A file uri for the image `src`, or null when it is missing or can't be shown (SVG). */
  get: (src: string) => Promise<string | null>;
};

/** Cache files for one document's images; deleted when the document changes or unmounts. */
export function useResourceFiles(doc: Doc | null): ResourceFiles {
  const files = useMemo(() => {
    // Created on first use, not during render.
    let dir: Directory | null = null;
    const folder = () =>
      (dir ??= new Directory(
        Paths.cache,
        DOC_RES_CACHE_DIR,
        `${Date.now().toString(36)}-${seq++}`,
      ));
    const written = new Map<string, Promise<string | null>>();
    const write = async (res: Resource | undefined): Promise<string | null> => {
      if (!res || !(res.mime in EXT)) return null;
      const target = folder();
      target.create({ intermediates: true, idempotent: true });
      const file = new File(target, `${written.size}.${extOf(res.mime)}`);
      await file.write(res.bytes);
      return file.uri;
    };
    return {
      release: () => {
        try {
          if (dir?.exists) dir.delete();
        } catch {
          // cache cleanup is best-effort
        }
      },
      get: (src: string) => {
        let uri = written.get(src);
        if (!uri) {
          uri = write(doc?.resources.get(src)).catch(() => null);
          written.set(src, uri);
        }
        return uri;
      },
    };
  }, [doc]);

  useEffect(() => files.release, [files]);

  return files;
}

/**
 * Re-encodes an image pdf-lib can't embed (WebP, GIF, BMP) as JPEG via a temp cache file, for
 * docToPdf's `convertImage`. Returns null to skip images the device can't decode (SVG).
 */
export async function convertImageForPdf(res: Resource): Promise<Uint8Array | null> {
  if (!(res.mime in EXT)) return null;
  const src = new File(
    Paths.cache,
    `pdf-img-${Date.now().toString(36)}-${seq++}.${extOf(res.mime)}`,
  );
  let out: string | null = null;
  try {
    await src.write(res.bytes);
    const jpeg = await transformImage(src.uri, { format: 'jpeg', quality: 0.85, maxEdge: 2400 });
    out = jpeg.uri;
    return await new File(jpeg.uri).bytes();
  } catch {
    return null;
  } finally {
    deleteFile(src.uri);
    if (out) deleteFile(out);
  }
}
