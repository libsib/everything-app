/**
 * User-perceived characters (grapheme clusters), so "👍🏽", "🇮🇳" and "é" (e + accent)
 * each count as one. Uses Intl.Segmenter when the engine has it, else a
 * close-enough fallback covering marks, ZWJ sequences, modifiers and flags.
 */

type SegmenterLike = { segment(text: string): Iterable<{ segment: string }> };

function nativeSegmenter(): SegmenterLike | null {
  const Seg = (Intl as { Segmenter?: new (l?: string, o?: object) => SegmenterLike }).Segmenter;
  if (typeof Seg !== 'function') return null;
  try {
    return new Seg(undefined, { granularity: 'grapheme' });
  } catch {
    return null;
  }
}

const segmenter = nativeSegmenter();

/** Regex with a plain-range fallback for engines without Unicode property escapes. */
export function unicodeRegex(pattern: string, fallback: RegExp, flags = 'u'): RegExp {
  try {
    return new RegExp(pattern, flags);
  } catch {
    return fallback;
  }
}

const MARK = unicodeRegex(
  '^\\p{M}$',
  /^[\u0300-\u036f\u0483-\u0489\u0591-\u05bd\u0610-\u061a\u064b-\u065f\u0900-\u0903\u093a-\u094f\u0e31\u0e34-\u0e3a\u0e47-\u0e4e\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]$/,
);

const ZWJ = 0x200d;

/** Code points that always attach to the previous cluster. */
function isExtender(cp: number, ch: string): boolean {
  return (
    cp === ZWJ ||
    (cp >= 0xfe00 && cp <= 0xfe0f) || // variation selectors
    (cp >= 0x1f3fb && cp <= 0x1f3ff) || // skin-tone modifiers
    (cp >= 0xe0020 && cp <= 0xe007f) || // tag sequences (subdivision flags)
    (cp >= 0xe0100 && cp <= 0xe01ef) ||
    MARK.test(ch)
  );
}

const isRegionalIndicator = (cp: number) => cp >= 0x1f1e6 && cp <= 0x1f1ff;

function fallbackGraphemes(text: string): string[] {
  const out: string[] = [];
  let prevCp = -1;
  let riRun = 0; // regional indicators in the current cluster
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    const last = out.length - 1;
    const join =
      last >= 0 &&
      ((prevCp === 0x0d && cp === 0x0a) ||
        isExtender(cp, ch) ||
        prevCp === ZWJ ||
        (isRegionalIndicator(cp) && isRegionalIndicator(prevCp) && riRun % 2 === 1));
    if (join) {
      out[last] += ch;
      riRun = isRegionalIndicator(cp) ? riRun + 1 : riRun;
    } else {
      out.push(ch);
      riRun = isRegionalIndicator(cp) ? 1 : 0;
    }
    prevCp = cp;
  }
  return out;
}

export function graphemes(text: string): string[] {
  if (!text) return [];
  if (segmenter) return Array.from(segmenter.segment(text), (s) => s.segment);
  return fallbackGraphemes(text);
}
