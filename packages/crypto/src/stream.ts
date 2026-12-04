/**
 * Chunked AEAD (STREAM construction) on Uint8Arrays. No file IO here: the file
 * code in ./fileio.ts and the in-memory helpers below both drive these.
 * Pure: no React Native or Expo imports.
 */
import { gcm } from '@noble/ciphers/aes.js';
import { chacha20poly1305, xchacha20poly1305 } from '@noble/ciphers/chacha.js';

import { concatBytes, wipe } from '@everything/shared';
import { DAMAGED, EncryptError, WRONG_SECRET } from './errors';
import {
  chunkNonce,
  cipherChunkCount,
  DEFAULT_CHUNK_SIZE,
  DEFAULT_SCRYPT,
  encodeHeader,
  noncePrefixLength,
  parseHeader,
  plainChunkCount,
  SALT_LENGTH,
  TAG_LENGTH,
  type CipherId,
  type Header,
  type ScryptParams,
} from './format';
import { deriveFileKey, type ScryptFn, type Secret } from './keys';

type Aead = { encrypt(plain: Uint8Array): Uint8Array; decrypt(sealed: Uint8Array): Uint8Array };

function aead(cipher: CipherId, key: Uint8Array, nonce: Uint8Array, aad: Uint8Array): Aead {
  switch (cipher) {
    case 'aes-256-gcm':
      return gcm(key, nonce, aad);
    case 'chacha20-poly1305':
      return chacha20poly1305(key, nonce, aad);
    case 'xchacha20-poly1305':
      return xchacha20poly1305(key, nonce, aad);
  }
}

/** Seals chunks in order. Call `seal` once per chunk; pass last=true on the final one. */
export class ChunkSealer {
  private counter = 0;
  private done = false;

  constructor(
    private readonly header: Header,
    private readonly aad: Uint8Array,
    private key: Uint8Array,
  ) {}

  seal(plain: Uint8Array, last: boolean): Uint8Array {
    if (this.done) throw new EncryptError('Stream already finished.');
    const nonce = chunkNonce(this.header.noncePrefix, this.counter++, last);
    const out = aead(this.header.cipher, this.key, nonce, this.aad).encrypt(plain);
    if (last) this.finish();
    return out;
  }

  finish(): void {
    this.done = true;
    wipe(this.key);
  }
}

/** Opens chunks in order. A tag failure becomes a clean EncryptError, never garbage. */
export class ChunkOpener {
  private counter = 0;
  private done = false;

  constructor(
    private readonly header: Header,
    private readonly aad: Uint8Array,
    private key: Uint8Array,
  ) {}

  open(sealed: Uint8Array, last: boolean): Uint8Array {
    if (this.done) throw new EncryptError(DAMAGED);
    if (sealed.length < TAG_LENGTH) throw new EncryptError(DAMAGED);
    const index = this.counter++;
    const nonce = chunkNonce(this.header.noncePrefix, index, last);
    try {
      const out = aead(this.header.cipher, this.key, nonce, this.aad).decrypt(sealed);
      if (last) this.finish();
      return out;
    } catch {
      // The first chunk is the first time the key is checked, so a failure there is
      // usually a wrong secret. Later failures mean the data itself was changed.
      throw new EncryptError(index === 0 ? WRONG_SECRET : DAMAGED);
    }
  }

  finish(): void {
    this.done = true;
    wipe(this.key);
  }
}

export type EncryptSetup = {
  cipher: CipherId;
  secret: Secret;
  /** Original file name stored in the header ('' for text). */
  name: string;
  /** Source of cryptographically secure random bytes. */
  random: (length: number) => Uint8Array;
  chunkSize?: number;
  /** Only for tests: the app always uses DEFAULT_SCRYPT. */
  scrypt?: ScryptParams;
  onKdfProgress?: (fraction: number) => void;
  /** scrypt implementation (defaults to pure JS). */
  kdf?: ScryptFn;
  isCancelled?: () => boolean;
};

/** Builds a fresh header (random salt and nonce prefix) and derives the file key. */
export async function prepareEncrypt(
  setup: EncryptSetup,
): Promise<{ header: Header; headerBytes: Uint8Array; key: Uint8Array }> {
  const { cipher, secret, random } = setup;
  const header: Header = {
    cipher,
    keySource: secret.kind === 'password' ? 'password' : 'keyfile',
    kdf: secret.kind === 'password' ? (setup.scrypt ?? DEFAULT_SCRYPT) : { logN: 0, r: 0, p: 0 },
    salt: random(SALT_LENGTH),
    chunkSize: setup.chunkSize ?? DEFAULT_CHUNK_SIZE,
    noncePrefix: random(noncePrefixLength(cipher)),
    name: setup.name,
  };
  const headerBytes = encodeHeader(header);
  const key = await deriveFileKey(
    secret,
    header,
    setup.onKdfProgress,
    setup.kdf,
    setup.isCancelled,
  );
  return { header, headerBytes, key };
}

/** prepareEncrypt plus a sealer for the JS chunk loop. */
export async function startEncrypt(
  setup: EncryptSetup,
): Promise<{ header: Header; headerBytes: Uint8Array; sealer: ChunkSealer }> {
  const { header, headerBytes, key } = await prepareEncrypt(setup);
  return { header, headerBytes, sealer: new ChunkSealer(header, headerBytes, key) };
}

/** Derives the file key for an already-parsed header. */
export async function startDecrypt(
  header: Header,
  raw: Uint8Array,
  secret: Secret,
  onKdfProgress?: (fraction: number) => void,
  kdf?: ScryptFn,
  isCancelled?: () => boolean,
): Promise<ChunkOpener> {
  const key = await deriveFileKey(secret, header, onKdfProgress, kdf, isCancelled);
  return new ChunkOpener(header, raw, key);
}

/** Encrypts a whole buffer in memory (used for text, and by tests). */
export async function encryptBytes(plain: Uint8Array, setup: EncryptSetup): Promise<Uint8Array> {
  const { header, headerBytes, sealer } = await startEncrypt(setup);
  const size = header.chunkSize;
  const count = plainChunkCount(plain.length, size);
  const parts: Uint8Array[] = [headerBytes];
  for (let i = 0; i < count; i++) {
    parts.push(sealer.seal(plain.subarray(i * size, (i + 1) * size), i === count - 1));
  }
  return concatBytes(...parts);
}

/** Decrypts a whole buffer in memory. Returns the plaintext and the stored name. */
export async function decryptBytes(
  data: Uint8Array,
  secret: Secret,
  onKdfProgress?: (fraction: number) => void,
  kdf?: ScryptFn,
): Promise<{ plain: Uint8Array; header: Header }> {
  const { header, raw } = parseHeader(data);
  const body = data.subarray(raw.length);
  const count = cipherChunkCount(body.length, header.chunkSize);
  const opener = await startDecrypt(header, raw, secret, onKdfProgress, kdf);
  const full = header.chunkSize + TAG_LENGTH;
  const parts: Uint8Array[] = [];
  for (let i = 0; i < count; i++) {
    parts.push(opener.open(body.subarray(i * full, (i + 1) * full), i === count - 1));
  }
  return { plain: concatBytes(...parts), header };
}
