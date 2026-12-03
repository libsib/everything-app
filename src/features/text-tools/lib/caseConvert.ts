import { unicodeRegex } from './graphemes';

export type CaseStyle = 'upper' | 'lower' | 'title' | 'sentence' | 'camel' | 'snake' | 'kebab';

/** Words kept lowercase in Title Case unless first or last. */
const MINOR_WORDS = new Set(
  'a an and as at but by for in nor of on or per the to vs via'.split(' '),
);

const LETTER = unicodeRegex('\\p{L}', /[A-Za-zÀ-ɏͰ-ϿЀ-ӿ]/);
const NON_ALNUM = unicodeRegex('[^\\p{L}\\p{N}]+', /[^A-Za-z0-9À-ɏͰ-ϿЀ-ӿ]+/, 'gu');

/** Uppercases the first letter of a word and lowercases the rest. */
function capitalize(word: string): string {
  const lower = word.toLowerCase();
  const i = lower.search(LETTER);
  if (i < 0) return lower;
  const first = String.fromCodePoint(lower.codePointAt(i) ?? 0);
  return lower.slice(0, i) + first.toUpperCase() + lower.slice(i + first.length);
}

function titleCase(line: string): string {
  const parts = line.split(/(\s+)/);
  const wordIdx = parts.map((p, i) => (p.trim() ? i : -1)).filter((i) => i >= 0);
  const first = wordIdx[0];
  const last = wordIdx[wordIdx.length - 1];
  return parts
    .map((p, i) => {
      if (!p.trim()) return p;
      const bare = p.toLowerCase().replace(NON_ALNUM, '');
      return i !== first && i !== last && MINOR_WORDS.has(bare) ? p.toLowerCase() : capitalize(p);
    })
    .join('');
}

function sentenceCase(text: string): string {
  return text
    .toLowerCase()
    .replace(/(^|[.!?]\s+|\n\s*)(\S)/g, (_, lead: string, ch: string) => lead + ch.toUpperCase())
    .replace(/(^|\s)i(?=\s|[.,!?;:'’]|$)/g, '$1I');
}

/** Splits identifiers and prose into lowercase words: "parseHTTPResponse v2" → parse http response v2. */
function identifierWords(line: string): string[] {
  return line
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(NON_ALNUM)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
}

function camelCase(line: string): string {
  return identifierWords(line)
    .map((w, i) => (i === 0 ? w : capitalize(w)))
    .join('');
}

const perLine = (text: string, fn: (line: string) => string) => text.split('\n').map(fn).join('\n');

export function convertCase(text: string, style: CaseStyle): string {
  switch (style) {
    case 'upper':
      return text.toUpperCase();
    case 'lower':
      return text.toLowerCase();
    case 'title':
      return perLine(text, titleCase);
    case 'sentence':
      return sentenceCase(text);
    case 'camel':
      return perLine(text, camelCase);
    case 'snake':
      return perLine(text, (l) => identifierWords(l).join('_'));
    case 'kebab':
      return perLine(text, (l) => identifierWords(l).join('-'));
  }
}
