/**
 * pdf-lib needs `crypto.getRandomValues` to encrypt (`encryptPdf` from '@everything/pdf').
 * React Native doesn't ship one, so importing this module installs expo-crypto's. It runs
 * once at startup (first import in app/_layout.tsx) and again harmlessly from core/pdf.
 */
import { getRandomValues } from 'expo-crypto';

export function installRandomValuesPolyfill(): void {
  const g = globalThis as { crypto?: { getRandomValues?: unknown } };
  if (typeof g.crypto?.getRandomValues === 'function') return;
  g.crypto = { ...(g.crypto ?? {}), getRandomValues };
}

installRandomValuesPolyfill();
