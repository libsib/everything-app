import { File } from 'expo-file-system';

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

/** Packs existing local output files into a single stored .zip archive. */
export async function zipOutputs(
  files: readonly OutputFile[],
  archiveName = 'outputs.zip',
): Promise<OutputFile> {
  const entries = await Promise.all(
    files.map(async (f) => ({ name: f.name, bytes: await new File(f.uri).bytes() })),
  );
  return writeZip(archiveName, entries);
}
