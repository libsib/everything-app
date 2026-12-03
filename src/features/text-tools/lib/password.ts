import { WORDS } from './words';

/** Fills the array with random values (crypto-secure in the app). */
export type RandomFill = (array: Uint32Array) => Uint32Array;

export type PasswordOptions = {
  length: number;
  upper: boolean;
  lower: boolean;
  digits: boolean;
  symbols: boolean;
  /** Skip look-alike characters: I l 1 O 0. */
  avoidAmbiguous: boolean;
};

export type Strength = 'Weak' | 'Okay' | 'Strong' | 'Very strong';

export const MIN_LENGTH = 8;
export const MAX_LENGTH = 64;
export const MIN_WORDS = 4;
export const MAX_WORDS = 8;

const CLASSES = {
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lower: 'abcdefghijklmnopqrstuvwxyz',
  digits: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.<>?/~',
} as const;

const AMBIGUOUS = /[Il1O0]/g;

/** Uniform integer in [0, n) via rejection sampling, so no value is favoured. */
export function makeRandomInt(fill: RandomFill): (n: number) => number {
  const buf = new Uint32Array(64);
  let pos = buf.length;
  return (n) => {
    if (n < 1 || n > 2 ** 32) throw new RangeError('n out of range');
    const limit = Math.floor(2 ** 32 / n) * n;
    for (;;) {
      if (pos >= buf.length) {
        fill(buf);
        pos = 0;
      }
      const v = buf[pos++];
      if (v < limit) return v % n;
    }
  };
}

function charSets(o: PasswordOptions): string[] {
  return (Object.keys(CLASSES) as (keyof typeof CLASSES)[])
    .filter((k) => o[k])
    .map((k) => (o.avoidAmbiguous ? CLASSES[k].replace(AMBIGUOUS, '') : CLASSES[k]));
}

/** Pool size for entropy; 0 when no class is selected. */
export function poolSize(o: PasswordOptions): number {
  return charSets(o).reduce((n, s) => n + s.length, 0);
}

/**
 * Random password with at least one character from every selected class:
 * one pick per class, the rest from the whole pool, then a Fisher–Yates shuffle.
 */
export function generatePassword(o: PasswordOptions, fill: RandomFill): string {
  const sets = charSets(o);
  if (sets.length === 0) return '';
  const length = Math.min(MAX_LENGTH, Math.max(MIN_LENGTH, Math.round(o.length)));
  const rand = makeRandomInt(fill);
  const pool = sets.join('');
  const chars = sets.map((s) => s[rand(s.length)]);
  while (chars.length < length) chars.push(pool[rand(pool.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export type PassphraseOptions = { words: number; separator: string; capitalize: boolean };

export function generatePassphrase(o: PassphraseOptions, fill: RandomFill): string {
  const rand = makeRandomInt(fill);
  const count = Math.min(MAX_WORDS, Math.max(MIN_WORDS, Math.round(o.words)));
  return Array.from({ length: count }, () => {
    const w = WORDS[rand(WORDS.length)];
    return o.capitalize ? w[0].toUpperCase() + w.slice(1) : w;
  }).join(o.separator);
}

export function passwordEntropy(o: PasswordOptions): number {
  const pool = poolSize(o);
  return pool > 1 ? o.length * Math.log2(pool) : 0;
}

export function passphraseEntropy(words: number): number {
  return words * Math.log2(WORDS.length);
}

export function strength(bits: number): Strength {
  if (bits < 40) return 'Weak';
  if (bits < 60) return 'Okay';
  if (bits < 80) return 'Strong';
  return 'Very strong';
}
