import { getRandomBytes } from 'expo-crypto';

/** Cryptographically secure random bytes from the OS (SecureRandom / SecRandomCopyBytes). */
export function randomBytes(length: number): Uint8Array {
  return getRandomBytes(length);
}
