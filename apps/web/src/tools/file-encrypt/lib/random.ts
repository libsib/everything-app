/** Cryptographically secure random bytes from Web Crypto (works in pages, workers and bun). */
export function randomBytes(length: number): Uint8Array {
  return globalThis.crypto.getRandomValues(new Uint8Array(length));
}
