/**
 * Turns a password or key file into the per-file key, and reads/writes key files.
 * Pure: no React Native or Expo imports.
 */
import { hkdf } from '@noble/hashes/hkdf.js';
import { scryptAsync } from '@noble/hashes/scrypt.js';
import { sha256 } from '@noble/hashes/sha2.js';

import { utf8Encode } from '@/core/utils/utf8';

import { fromBase64, toBase64 } from './bytes';
import { EncryptError } from './errors';
import { cipherInfo, isCipherId, KEY_LENGTH, type CipherId, type Header } from './format';

/** What the user supplies: a password, or the 32 raw bytes from a key file. */
export type Secret = { kind: 'password'; password: string } | { kind: 'keyfile'; key: Uint8Array };

/** scrypt implementation: noble (pure JS) by default, the native module on Android. */
export type ScryptFn = (
  password: Uint8Array,
  salt: Uint8Array,
  opts: {
    N: number;
    r: number;
    p: number;
    dkLen: number;
    onProgress?: (fraction: number) => void;
    isCancelled?: () => boolean;
  },
) => Promise<Uint8Array>;

const jsScrypt: ScryptFn = (password, salt, { N, r, p, dkLen, onProgress }) =>
  scryptAsync(password, salt, { N, r, p, dkLen, onProgress });

/** Limits for scrypt settings read from a header, so a hostile file can't exhaust memory. */
const SCRYPT_LIMITS = { minLogN: 10, maxLogN: 20, maxR: 32, maxP: 16, maxMem: 512 * 1024 * 1024 };

export function checkScryptParams({ logN, r, p }: Header['kdf']): void {
  const ok =
    logN >= SCRYPT_LIMITS.minLogN &&
    logN <= SCRYPT_LIMITS.maxLogN &&
    r >= 1 &&
    r <= SCRYPT_LIMITS.maxR &&
    p >= 1 &&
    p <= SCRYPT_LIMITS.maxP &&
    128 * r * 2 ** logN <= SCRYPT_LIMITS.maxMem;
  if (!ok) throw new EncryptError('This file uses password settings this app doesn’t support.');
}

/**
 * Derives the key that encrypts this one file.
 * - password: scrypt(password, salt) with the header's N/r/p.
 * - key file: HKDF-SHA256(key, salt, "EVRYENC1 file key" ‖ cipher code). The random
 *   salt gives every file its own key, so reusing a key file never reuses a nonce.
 */
export async function deriveFileKey(
  secret: Secret,
  header: Header,
  onProgress?: (fraction: number) => void,
  scrypt: ScryptFn = jsScrypt,
  isCancelled?: () => boolean,
): Promise<Uint8Array> {
  if (header.keySource === 'password') {
    if (secret.kind !== 'password') {
      throw new EncryptError('This file was locked with a password, not a key file.');
    }
    if (!secret.password) throw new EncryptError('Enter the password.');
    checkScryptParams(header.kdf);
    return scrypt(utf8Encode(secret.password), header.salt, {
      N: 2 ** header.kdf.logN,
      r: header.kdf.r,
      p: header.kdf.p,
      dkLen: KEY_LENGTH,
      onProgress,
      isCancelled,
    });
  }
  if (secret.kind !== 'keyfile') {
    throw new EncryptError('This file was locked with a key file, not a password.');
  }
  if (secret.key.length !== KEY_LENGTH) throw new EncryptError('The key must be 32 bytes.');
  const info = new Uint8Array([...utf8Encode('EVRYENC1 file key'), cipherInfo(header.cipher).code]);
  return hkdf(sha256, secret.key, header.salt, info, KEY_LENGTH);
}

export const KEY_FILE_EXTENSION = '.everything-key';
/** Key files are tiny; refuse to read anything bigger than this. */
export const MAX_KEY_FILE_BYTES = 4096;

export type KeyFile = { key: Uint8Array; alg: CipherId; created: string };

export function buildKeyFile(key: Uint8Array, alg: CipherId, created = new Date()): string {
  if (key.length !== KEY_LENGTH) throw new EncryptError('The key must be 32 bytes.');
  return `${JSON.stringify(
    { type: 'everything-key', v: 1, alg, key: toBase64(key), created: created.toISOString() },
    null,
    2,
  )}\n`;
}

const NOT_A_KEY = 'This isn’t a key file from this app.';

export function parseKeyFile(text: string): KeyFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new EncryptError(NOT_A_KEY);
  }
  if (typeof data !== 'object' || data === null) throw new EncryptError(NOT_A_KEY);
  const obj = data as Record<string, unknown>;
  if (obj.type !== 'everything-key') throw new EncryptError(NOT_A_KEY);
  if (obj.v !== 1) {
    throw new EncryptError('This key file is from a newer version of the app. Update to use it.');
  }
  if (typeof obj.key !== 'string') throw new EncryptError('This key file is damaged (no key).');
  let key: Uint8Array;
  try {
    key = fromBase64(obj.key);
  } catch {
    throw new EncryptError('This key file is damaged (the key isn’t valid base64).');
  }
  if (key.length !== KEY_LENGTH) {
    throw new EncryptError(`This key file is damaged (key is ${key.length} bytes, expected 32).`);
  }
  return {
    key,
    alg: isCipherId(obj.alg) ? obj.alg : 'aes-256-gcm',
    created: typeof obj.created === 'string' ? obj.created : '',
  };
}
