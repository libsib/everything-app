import { utf8Decode, utf8Encode } from '@everything/shared';

import { graphemes } from './graphemes';

export type TransformId =
  | 'base64-encode'
  | 'base64-decode'
  | 'url-encode'
  | 'url-decode'
  | 'tidy-spaces'
  | 'join-lines'
  | 'sort-lines'
  | 'dedupe-lines'
  | 'reverse';

export type TransformResult = { ok: true; text: string } | { ok: false; error: string };

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function base64Encode(text: string): string {
  const bytes = utf8Encode(text);
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? B64[n & 63] : '=';
  }
  return out;
}

/** Accepts standard and URL-safe alphabets, optional padding and whitespace. */
export function base64Decode(input: string): string {
  const clean = input.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  if (!/^[A-Za-z0-9+/]*$/.test(clean) || clean.length % 4 === 1) {
    throw new Error('Not valid Base64');
  }
  const bytes = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let bits = 0;
  let acc = 0;
  let j = 0;
  for (const ch of clean) {
    acc = (acc << 6) | B64.indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[j++] = (acc >> bits) & 0xff;
    }
  }
  try {
    return utf8Decode(bytes);
  } catch {
    throw new Error('Decoded data is binary, not text');
  }
}

function tidySpaces(text: string): string {
  return text
    .split(/\r\n|\r|\n/)
    .map((line) => line.replace(/[^\S\n]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const lines = (text: string) => text.split(/\r\n|\r|\n/);

function sortLines(text: string): string {
  return lines(text)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
    .join('\n');
}

function dedupeLines(text: string): string {
  return [...new Set(lines(text))].join('\n');
}

export function applyTransform(text: string, id: TransformId): TransformResult {
  try {
    switch (id) {
      case 'base64-encode':
        return { ok: true, text: base64Encode(text) };
      case 'base64-decode':
        return { ok: true, text: base64Decode(text) };
      case 'url-encode':
        return { ok: true, text: encodeURIComponent(text) };
      case 'url-decode':
        return { ok: true, text: decodeURIComponent(text) };
      case 'tidy-spaces':
        return { ok: true, text: tidySpaces(text) };
      case 'join-lines':
        return {
          ok: true,
          text: text
            .split(/\s*[\r\n]+\s*/)
            .filter(Boolean)
            .join(' '),
        };
      case 'sort-lines':
        return { ok: true, text: sortLines(text) };
      case 'dedupe-lines':
        return { ok: true, text: dedupeLines(text) };
      case 'reverse':
        return { ok: true, text: graphemes(text).reverse().join('') };
    }
  } catch (e) {
    if (e instanceof URIError) {
      const error =
        id === 'url-decode' ? 'Malformed URL encoding (check "%" sequences)' : 'Invalid characters';
      return { ok: false, error };
    }
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
