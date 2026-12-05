/** Worker side: packs a batch of outputs into one stored zip for "Download all". */
import { buildStoredZip, dedupeNames, ZIP_MIME } from '@everything/zip';

import type { ImageOutput, ImageOutputs } from './imageFiles';

/**
 * Gives every output a unique name (case-insensitive, like most file systems) and, when
 * there's more than one, adds `zipName` holding all of them.
 */
export async function withZip(files: ImageOutput[], zipName: string): Promise<ImageOutputs> {
  const names = dedupeNames(files.map((f) => f.name));
  const named = files.map((f, i) => ({ ...f, name: names[i] }));
  if (named.length < 2) return { files: named };
  const entries = await Promise.all(
    named.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.blob.arrayBuffer()) })),
  );
  const zip = buildStoredZip(entries);
  return {
    files: named,
    zip: { name: zipName, blob: new Blob([zip as Uint8Array<ArrayBuffer>], { type: ZIP_MIME }) },
  };
}
