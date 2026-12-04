/**
 * localStorage for the few tools that keep something on this device (saved currency
 * rates, QR scan history). Nothing stored here is ever sent anywhere.
 */
export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The browser's localStorage, or null when it's blocked (private modes, policies). */
export function browserStore(): KeyValueStore | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
