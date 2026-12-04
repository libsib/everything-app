/**
 * Checksums for the Hash tool. The app hashes with its native digest (expo-crypto);
 * the website uses WebCrypto for SHA text and these pure-JS hashers (@noble/hashes)
 * for MD5, which WebCrypto lacks, and for files streamed in chunks.
 */
import { md5, sha1 } from '@noble/hashes/legacy.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';

export type HashAlgorithm = 'MD5' | 'SHA-1' | 'SHA-256' | 'SHA-512';

export const HASH_ALGORITHMS: readonly HashAlgorithm[] = ['SHA-256', 'SHA-1', 'SHA-512', 'MD5'];

/** Case-insensitive, whitespace-tolerant digest comparison. */
export function sameDigest(a: string, b: string): boolean {
  const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase();
  return norm(a) === norm(b);
}

/** Lower-case hex of `bytes`. */
export function toHex(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

/** An incremental hasher: feed chunks with `update`, then read the hex digest once. */
export type Digest = {
  update: (chunk: Uint8Array) => void;
  hex: () => string;
};

const HASHERS = { MD5: md5, 'SHA-1': sha1, 'SHA-256': sha256, 'SHA-512': sha512 } as const;

export function createDigest(algorithm: HashAlgorithm): Digest {
  const h = HASHERS[algorithm].create();
  return {
    update: (chunk) => {
      h.update(chunk);
    },
    hex: () => toHex(h.digest()),
  };
}

/** Hex digest of `bytes` in one go. */
export function digestHex(algorithm: HashAlgorithm, bytes: Uint8Array): string {
  return toHex(HASHERS[algorithm](bytes));
}
