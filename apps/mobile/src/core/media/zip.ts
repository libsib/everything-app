import { buildStoredZip, type ZipEntry } from '@everything/zip';

import { writeOutput, type OutputFile } from './output';

export { ZIP_MIME, type ZipEntry } from '@everything/zip';

/**
 * Packs entries into one .zip in the output folder. Entries are stored, not deflated
 * (see `buildStoredZip` in @everything/zip).
 */
export async function writeZip(name: string, entries: readonly ZipEntry[]): Promise<OutputFile> {
  return writeOutput(name.endsWith('.zip') ? name : `${name}.zip`, buildStoredZip(entries));
}
