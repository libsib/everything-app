/**
 * Text mode: the same EVRYENC container over the text's UTF-8 bytes, as base64
 * with an `EVRYENC1:` prefix. Pure: no React Native or Expo imports.
 */
import { utf8Decode, utf8Encode } from '@/core/utils/utf8';

import { fromBase64, toBase64 } from './bytes';
import { EncryptError } from './errors';
import { parseHeader, type CipherId, type ParsedHeader, type ScryptParams } from './format';
import type { ScryptFn, Secret } from './keys';
import { decryptBytes, encryptBytes } from './stream';

export const ARMOR_PREFIX = 'EVRYENC1:';

export type TextEncryptOptions = {
  cipher: CipherId;
  secret: Secret;
  random: (length: number) => Uint8Array;
  scrypt?: ScryptParams;
  onKdfProgress?: (fraction: number) => void;
  kdf?: ScryptFn;
  isCancelled?: () => boolean;
};

export async function encryptText(text: string, opts: TextEncryptOptions): Promise<string> {
  const sealed = await encryptBytes(utf8Encode(text), { ...opts, name: '' });
  return ARMOR_PREFIX + toBase64(sealed);
}

/** True when the string looks like armored text (prefix present). */
export function looksArmored(input: string): boolean {
  return input.trim().startsWith(ARMOR_PREFIX);
}

/** Strips the prefix and base64-decodes. Throws a user-facing error if it isn't armored text. */
export function unarmor(input: string): Uint8Array {
  const trimmed = input.trim();
  if (!trimmed.startsWith(ARMOR_PREFIX)) {
    throw new EncryptError(`Encrypted text starts with “${ARMOR_PREFIX}”. Paste the whole thing.`);
  }
  try {
    return fromBase64(trimmed.slice(ARMOR_PREFIX.length));
  } catch {
    throw new EncryptError('The encrypted text is damaged (not valid base64).');
  }
}

/** Reads the header of armored text so the screen knows whether to ask for a password or key. */
export function peekArmored(input: string): ParsedHeader {
  return parseHeader(unarmor(input));
}

export async function decryptText(
  input: string,
  secret: Secret,
  onKdfProgress?: (fraction: number) => void,
  kdf?: ScryptFn,
): Promise<string> {
  const { plain } = await decryptBytes(unarmor(input), secret, onKdfProgress, kdf);
  try {
    return utf8Decode(plain);
  } catch {
    throw new EncryptError('This decrypted fine but isn’t text. Decrypt it as a file instead.');
  }
}
