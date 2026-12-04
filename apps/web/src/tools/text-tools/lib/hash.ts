/**
 * Browser glue for the Hash panel. SHA text hashes use WebCrypto (`crypto.subtle`);
 * MD5 (which WebCrypto lacks) and files use @everything/calc/text's incremental
 * hashers, because `crypto.subtle.digest` needs the whole input in memory at once.
 * Files are read with `Blob.slice` in chunks inside a worker (see ../worker.ts).
 * No DOM here, so test/text-tools.check.ts runs exactly this code in bun.
 */
import { createDigest, digestHex, toHex, type HashAlgorithm } from '@everything/calc/text';
import { utf8Encode } from '@everything/shared';

/** Hex digest of the text's UTF-8 bytes. */
export async function hashText(text: string, algorithm: HashAlgorithm): Promise<string> {
  const bytes = utf8Encode(text) as Uint8Array<ArrayBuffer>;
  if (algorithm === 'MD5') return digestHex('MD5', bytes);
  return toHex(new Uint8Array(await globalThis.crypto.subtle.digest(algorithm, bytes)));
}

export const HASH_CHUNK = 4 * 1024 * 1024;

export type HashFileJob = { file: Blob; algorithm: HashAlgorithm };

/** Hex digest of a Blob/File, one chunk in memory at a time. Progress is 0..1. */
export async function hashBlob(
  { file, algorithm }: HashFileJob,
  onProgress?: (fraction: number) => void,
  chunkSize = HASH_CHUNK,
): Promise<string> {
  const digest = createDigest(algorithm);
  for (let start = 0; start < file.size; start += chunkSize) {
    let chunk: Uint8Array;
    try {
      chunk = new Uint8Array(await file.slice(start, start + chunkSize).arrayBuffer());
    } catch {
      throw new Error(
        'The file couldn’t be read. It may have been changed, moved or deleted. Choose it again.',
      );
    }
    digest.update(chunk);
    onProgress?.(Math.min(1, (start + chunk.length) / file.size));
  }
  return digest.hex();
}
