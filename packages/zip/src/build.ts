/** Builds a whole .zip in memory from bytes. For large inputs use `streamZip`. */
import { zipSync, type Zippable } from 'fflate';

export const ZIP_MIME = 'application/zip';

export type ZipEntry = { name: string; bytes: Uint8Array };

/**
 * Packs entries into one zip. Entries are stored, not deflated: callers zip
 * already-compressed files (PDF, JPEG), where deflate only costs time.
 */
export function buildStoredZip(entries: readonly ZipEntry[]): Uint8Array {
  const files: Zippable = {};
  for (const e of entries) files[e.name] = [e.bytes, { level: 0 }];
  return zipSync(files);
}
