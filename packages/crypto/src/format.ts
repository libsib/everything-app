/**
 * The EVRYENC v1 container: header layout, cipher table and per-chunk nonces.
 * See ../FORMAT.md for the byte layout. Pure: no React Native or Expo imports.
 */
import { utf8Decode, utf8Encode } from '@everything/shared';

import { EncryptError } from './errors';

export const MAGIC = Uint8Array.from([0x45, 0x56, 0x52, 0x59, 0x45, 0x4e, 0x43, 0x00]); // "EVRYENC\0"
export const VERSION = 1;
export const TAG_LENGTH = 16;
export const SALT_LENGTH = 16;
export const KEY_LENGTH = 32;
/** 1 MiB of plaintext per chunk. */
export const DEFAULT_CHUNK_SIZE = 1024 * 1024;
/** Upper bound accepted from a header, so a hostile file can't make us allocate gigabytes. */
export const MAX_CHUNK_SIZE = 16 * 1024 * 1024;
export const MAX_NAME_BYTES = 1024;
/** Counter (u32) + last flag (u8) at the end of every nonce. */
const NONCE_SUFFIX = 5;
/** Fixed part before the nonce prefix: magic..chunk size. */
const FIXED_LENGTH = 8 + 1 + 1 + 1 + 3 + SALT_LENGTH + 4;
const NONCE_MAX = 24;
/** Largest possible header; reading this many bytes is always enough to parse one. */
export const MAX_HEADER_LENGTH = FIXED_LENGTH + (NONCE_MAX - NONCE_SUFFIX) + 2 + MAX_NAME_BYTES;

export type CipherId = 'aes-256-gcm' | 'chacha20-poly1305' | 'xchacha20-poly1305';

export type CipherInfo = {
  id: CipherId;
  code: number;
  label: string;
  hint: string;
  nonceLength: number;
};

export const CIPHERS: readonly CipherInfo[] = [
  {
    id: 'aes-256-gcm',
    code: 1,
    label: 'AES-256-GCM',
    hint: 'The standard. Widely supported by other tools.',
    nonceLength: 12,
  },
  {
    id: 'chacha20-poly1305',
    code: 2,
    label: 'ChaCha20-Poly1305',
    hint: 'Modern and fast in software. Used by TLS and WireGuard.',
    nonceLength: 12,
  },
  {
    id: 'xchacha20-poly1305',
    code: 3,
    label: 'XChaCha20-Poly1305',
    hint: 'ChaCha20 with a longer 24-byte nonce. Extra safety margin.',
    nonceLength: 24,
  },
];

export const DEFAULT_CIPHER: CipherId = 'aes-256-gcm';

export function cipherInfo(id: CipherId): CipherInfo {
  const found = CIPHERS.find((c) => c.id === id);
  if (!found) throw new EncryptError('Unknown algorithm.');
  return found;
}

export function isCipherId(value: unknown): value is CipherId {
  return CIPHERS.some((c) => c.id === value);
}

export type KeySource = 'password' | 'keyfile';

export type ScryptParams = { logN: number; r: number; p: number };

/** scrypt N=2^17, r=8, p=1: about 128 MiB of memory per derivation. */
export const DEFAULT_SCRYPT: ScryptParams = { logN: 17, r: 8, p: 1 };

export type Header = {
  cipher: CipherId;
  keySource: KeySource;
  /** All zero for key files. */
  kdf: ScryptParams;
  /** scrypt salt for passwords; HKDF salt for key files. */
  salt: Uint8Array;
  chunkSize: number;
  noncePrefix: Uint8Array;
  /** Original file name; empty for text. */
  name: string;
};

export function noncePrefixLength(cipher: CipherId): number {
  return cipherInfo(cipher).nonceLength - NONCE_SUFFIX;
}

/** Serialises a header. These exact bytes are also the AAD of every chunk. */
export function encodeHeader(h: Header): Uint8Array {
  const info = cipherInfo(h.cipher);
  const name = utf8Encode(h.name);
  if (name.length > MAX_NAME_BYTES) throw new EncryptError('File name is too long.');
  if (h.salt.length !== SALT_LENGTH) throw new EncryptError('Bad salt length.');
  if (h.noncePrefix.length !== info.nonceLength - NONCE_SUFFIX) {
    throw new EncryptError('Bad nonce prefix length.');
  }
  if (!Number.isInteger(h.chunkSize) || h.chunkSize < 1 || h.chunkSize > MAX_CHUNK_SIZE) {
    throw new EncryptError('Bad chunk size.');
  }

  const out = new Uint8Array(FIXED_LENGTH + h.noncePrefix.length + 2 + name.length);
  const view = new DataView(out.buffer);
  out.set(MAGIC, 0);
  out[8] = VERSION;
  out[9] = info.code;
  out[10] = h.keySource === 'password' ? 0 : 1;
  out[11] = h.kdf.logN;
  out[12] = h.kdf.r;
  out[13] = h.kdf.p;
  out.set(h.salt, 14);
  view.setUint32(30, h.chunkSize, true);
  let at = FIXED_LENGTH;
  out.set(h.noncePrefix, at);
  at += h.noncePrefix.length;
  view.setUint16(at, name.length, true);
  out.set(name, at + 2);
  return out;
}

/** True when the bytes start with the EVRYENC magic. */
export function hasMagic(bytes: Uint8Array): boolean {
  if (bytes.length < MAGIC.length) return false;
  for (let i = 0; i < MAGIC.length; i++) if (bytes[i] !== MAGIC[i]) return false;
  return true;
}

export type ParsedHeader = { header: Header; /** Raw header bytes (the AAD). */ raw: Uint8Array };

/**
 * Parses a header from the start of `bytes` (which may hold more data after it).
 * Read at least MAX_HEADER_LENGTH bytes, or the whole file if it's smaller.
 */
export function parseHeader(bytes: Uint8Array): ParsedHeader {
  if (!hasMagic(bytes)) throw new EncryptError('This isn’t a file encrypted by this app.');
  if (bytes.length < FIXED_LENGTH) throw new EncryptError('The encrypted file is cut short.');
  if (bytes[8] !== VERSION) {
    throw new EncryptError('This file was made by a newer version of the app. Update to open it.');
  }
  const cipher = CIPHERS.find((c) => c.code === bytes[9]);
  if (!cipher) throw new EncryptError('This file uses an algorithm this app doesn’t know.');
  const source = bytes[10];
  if (source !== 0 && source !== 1) throw new EncryptError('This file’s header is damaged.');

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunkSize = view.getUint32(30, true);
  if (chunkSize < 1 || chunkSize > MAX_CHUNK_SIZE) {
    throw new EncryptError('This file’s header is damaged.');
  }

  const prefixLength = cipher.nonceLength - NONCE_SUFFIX;
  let at = FIXED_LENGTH;
  if (bytes.length < at + prefixLength + 2)
    throw new EncryptError('The encrypted file is cut short.');
  const noncePrefix = bytes.slice(at, at + prefixLength);
  at += prefixLength;
  const nameLength = view.getUint16(at, true);
  at += 2;
  if (nameLength > MAX_NAME_BYTES) throw new EncryptError('This file’s header is damaged.');
  if (bytes.length < at + nameLength) throw new EncryptError('The encrypted file is cut short.');
  let name: string;
  try {
    name = utf8Decode(bytes.subarray(at, at + nameLength));
  } catch {
    throw new EncryptError('This file’s header is damaged.');
  }
  at += nameLength;

  return {
    header: {
      cipher: cipher.id,
      keySource: source === 0 ? 'password' : 'keyfile',
      kdf: { logN: bytes[11], r: bytes[12], p: bytes[13] },
      salt: bytes.slice(14, 14 + SALT_LENGTH),
      chunkSize,
      noncePrefix,
      name,
    },
    raw: bytes.slice(0, at),
  };
}

/** STREAM nonce: prefix ‖ u32 BE chunk counter ‖ u8 last-flag. */
export function chunkNonce(prefix: Uint8Array, counter: number, last: boolean): Uint8Array {
  if (!Number.isInteger(counter) || counter < 0 || counter > 0xffffffff) {
    throw new EncryptError('File is too large.');
  }
  const nonce = new Uint8Array(prefix.length + NONCE_SUFFIX);
  nonce.set(prefix, 0);
  new DataView(nonce.buffer).setUint32(prefix.length, counter, false);
  nonce[prefix.length + 4] = last ? 1 : 0;
  return nonce;
}

/** How many chunks a plaintext of `length` bytes becomes. Empty input is one empty chunk. */
export function plainChunkCount(length: number, chunkSize: number): number {
  return Math.max(1, Math.ceil(length / chunkSize));
}

/**
 * How many chunks an encrypted body of `length` bytes holds. Every chunk but the
 * last is exactly chunkSize + TAG_LENGTH bytes; the last is TAG_LENGTH or more.
 */
export function cipherChunkCount(length: number, chunkSize: number): number {
  const full = chunkSize + TAG_LENGTH;
  if (length < TAG_LENGTH) throw new EncryptError('The encrypted file is cut short.');
  const count = Math.ceil(length / full);
  const lastLength = length - (count - 1) * full;
  if (lastLength < TAG_LENGTH) throw new EncryptError('The encrypted file is cut short.');
  return count;
}

/** Makes a name from the header safe to use as a file name. */
export function safeFileName(name: string, fallback = 'decrypted'): string {
  const clean = name.replace(/[/\\:*?"<>|\u0000-\u001f]+/g, '_').trim();
  return clean && clean !== '.' && clean !== '..' ? clean.slice(0, 200) : fallback;
}
