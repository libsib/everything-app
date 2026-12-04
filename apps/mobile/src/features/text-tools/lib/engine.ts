import {
  CryptoDigestAlgorithm,
  CryptoEncoding,
  digestStringAsync,
  getRandomValues,
} from 'expo-crypto';
import { File } from 'expo-file-system';

import type { RandomFill } from '@everything/calc/text';

import type { HashAlgorithm } from './digest';

const CRYPTO_ALGO: Record<HashAlgorithm, CryptoDigestAlgorithm> = {
  MD5: CryptoDigestAlgorithm.MD5,
  'SHA-1': CryptoDigestAlgorithm.SHA1,
  'SHA-256': CryptoDigestAlgorithm.SHA256,
  'SHA-512': CryptoDigestAlgorithm.SHA512,
};

/** Hex digest of the text's UTF-8 bytes. */
export function hashText(text: string, algorithm: HashAlgorithm): Promise<string> {
  return digestStringAsync(CRYPTO_ALGO[algorithm], text, { encoding: CryptoEncoding.HEX });
}

/** Hex digest of a local file, streamed natively (no full read into JS memory). */
export async function hashFile(uri: string, algorithm: HashAlgorithm): Promise<string> {
  return (await new File(uri).digest(algorithm)).toLowerCase();
}

/** Cryptographically secure random fill (OS CSPRNG). */
export const secureFill: RandomFill = (array) => getRandomValues(array);
