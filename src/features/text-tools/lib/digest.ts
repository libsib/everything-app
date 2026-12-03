export type HashAlgorithm = 'MD5' | 'SHA-1' | 'SHA-256' | 'SHA-512';

export const HASH_ALGORITHMS: readonly HashAlgorithm[] = ['SHA-256', 'SHA-1', 'SHA-512', 'MD5'];

/** Hashing a file this big can take a while on a phone. */
export const LARGE_FILE_BYTES = 200 * 1024 * 1024;

/** Case-insensitive, whitespace-tolerant digest comparison. */
export function sameDigest(a: string, b: string): boolean {
  const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase();
  return norm(a) === norm(b);
}
