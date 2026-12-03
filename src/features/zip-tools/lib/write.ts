/**
 * Builds a .zip as a stream: each input is read in chunks and the archive is
 * written out as it grows, so memory stays flat and the UI gets to breathe.
 * Pure logic — file access comes in through callbacks.
 */
import { Zip, ZipDeflate, ZipPassThrough } from 'fflate';

import { dedupeNames, isPrecompressed } from './names';

export type ZipSource = {
  name: string;
  size: number;
  /** Reads up to `length` bytes at `offset`; a short read means end of file. */
  read: (offset: number, length: number) => Promise<Uint8Array>;
};

export type Compression = 'store' | 'normal';

/** Plain (non-ZIP64) archives can't describe anything at or above 4 GB. */
export const MAX_ZIP_BYTES = 0xffffffff - 64 * 1024 ** 2;
const CHUNK = 1024 * 1024;

const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export async function streamZip(
  sources: readonly ZipSource[],
  compression: Compression,
  write: (chunk: Uint8Array) => Promise<void>,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  const total = sources.reduce((sum, s) => sum + s.size, 0);
  if (total > MAX_ZIP_BYTES) {
    throw new Error('These files add up to 4 GB or more, which is too big for one zip.');
  }

  let pending: Uint8Array[] = [];
  let failure: Error | null = null;
  const zip = new Zip((err, chunk) => {
    if (err) failure = err;
    else pending.push(chunk);
  });
  const flush = async () => {
    if (failure) throw failure;
    const ready = pending;
    pending = [];
    for (const c of ready) await write(c);
  };

  const names = dedupeNames(sources.map((s) => s.name));
  let done = 0;
  for (const [i, src] of sources.entries()) {
    const name = names[i];
    const entry =
      compression === 'store' || isPrecompressed(name)
        ? new ZipPassThrough(name)
        : new ZipDeflate(name, { level: 6 });
    zip.add(entry);

    for (let offset = 0; ;) {
      const chunk = await src.read(offset, CHUNK);
      offset += chunk.length;
      const final = chunk.length < CHUNK;
      entry.push(chunk, final);
      await flush();
      done += chunk.length;
      onProgress?.(total > 0 ? Math.min(1, done / total) : (i + 1) / sources.length);
      await yieldToUi();
      if (final) break;
    }
  }
  zip.end();
  await flush();
}
