import { zipSync, type Zippable } from 'fflate';

import { writeOutput, type OutputFile } from './output';

export const ZIP_MIME = 'application/zip';

export type ZipEntry = { name: string; bytes: Uint8Array };

/**
 * Packs entries into one .zip in the output folder. Entries are stored, not deflated:
 * callers zip already-compressed files (PDF, JPEG), where deflate only costs time.
 */
export async function writeZip(name: string, entries: readonly ZipEntry[]): Promise<OutputFile> {
  const files: Zippable = {};
  for (const e of entries) files[e.name] = [e.bytes, { level: 0 }];
  return writeOutput(name.endsWith('.zip') ? name : `${name}.zip`, zipSync(files));
}
