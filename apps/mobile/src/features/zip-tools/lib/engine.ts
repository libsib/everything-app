/** File-system glue: the only file in this feature that touches expo-file-system. */
import { Directory, File, FileMode, type FileHandle } from 'expo-file-system';

import { baseName, deleteFile, reserveOutputPath, type OutputFile } from '@/core/media';

import { extractItem, readZipIndex, type ByteSource, type ZipIndex, type ZipItem } from './read';
import { streamZip, type Compression } from './write';

export type ZipInputFile = { uri: string; name: string; size: number };

/** Runs `job` with random-access reads of a local file, closing the handle afterwards. */
async function withSource<T>(uri: string, job: (src: ByteSource) => Promise<T>): Promise<T> {
  const file = new File(uri);
  const handle = file.open(FileMode.ReadOnly);
  try {
    return await job({
      size: handle.size ?? file.size,
      read: (offset, length) => {
        handle.offset = offset;
        return handle.readBytes(length);
      },
    });
  } finally {
    handle.close();
  }
}

/** Creates `file` and streams chunks into it; deletes the partial file on failure. */
async function writeStream(
  file: File,
  job: (write: (chunk: Uint8Array) => Promise<void>) => Promise<void>,
): Promise<void> {
  file.create({ intermediates: true, overwrite: true });
  const handle = file.open(FileMode.WriteOnly);
  try {
    await job((chunk) => handle.writeBytes(chunk));
  } catch (e) {
    handle.close();
    deleteFile(file.uri);
    throw e;
  }
  handle.close();
}

export async function createZip(
  files: readonly ZipInputFile[],
  archiveName: string,
  compression: Compression,
  onProgress: (fraction: number) => void,
): Promise<OutputFile> {
  const target = reserveOutputPath(archiveName);
  const out = new File(target.uri);
  // Inputs are read one after another, so only one handle is open at a time.
  const current: { handle: FileHandle | null } = { handle: null };
  const sources = files.map((f) => {
    let handle: FileHandle | null = null;
    return {
      name: f.name,
      size: f.size,
      read: async (offset: number, length: number) => {
        if (!handle) {
          current.handle?.close();
          current.handle = handle = new File(f.uri).open(FileMode.ReadOnly);
        }
        handle.offset = offset;
        return handle.readBytes(length);
      },
    };
  });
  try {
    await writeStream(out, (write) => streamZip(sources, compression, write, onProgress));
  } finally {
    current.handle?.close();
  }
  return { uri: out.uri, name: target.name, size: out.size };
}

export function openZip(uri: string): Promise<ZipIndex> {
  return withSource(uri, readZipIndex);
}

/** Extracts one entry into the output folder (name made unique). */
export function extractOne(
  zipUri: string,
  item: ZipItem,
  onProgress: (fraction: number) => void,
): Promise<OutputFile> {
  return withSource(zipUri, async (src) => {
    const target = reserveOutputPath(item.name);
    const out = new File(target.uri);
    await writeStream(out, (write) =>
      extractItem(src, item, write, (n) => onProgress(item.size ? n / item.size : 1)),
    );
    return { uri: out.uri, name: item.name, size: out.size };
  });
}

/**
 * Extracts every non-encrypted entry into a fresh folder in the output cache,
 * keeping the archive's folder structure.
 */
export function extractAll(
  zipUri: string,
  zipName: string,
  items: readonly ZipItem[],
  onProgress: (fraction: number) => void,
): Promise<OutputFile[]> {
  return withSource(zipUri, async (src) => {
    const root = new Directory(reserveOutputPath(baseName(zipName)).uri);
    root.create({ intermediates: true, idempotent: true });
    const todo = items.filter((i) => !i.encrypted);
    const total = todo.reduce((sum, i) => sum + i.size, 0);
    const results: OutputFile[] = [];
    let done = 0;
    for (const item of todo) {
      const out = new File(root, item.path);
      await writeStream(out, (write) =>
        extractItem(src, item, write, (n) =>
          onProgress(total ? (done + n) / total : results.length / todo.length),
        ),
      );
      done += item.size;
      results.push({ uri: out.uri, name: item.name, size: out.size });
    }
    return results;
  });
}
