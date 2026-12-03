/**
 * Pure text layout for the PDF: no PDF library here, so it can be tested on its own.
 * Units are PDF points (1/72 inch); y grows upwards from the bottom of the page.
 */

export type PageSize = 'a4' | 'letter';
export type FontSize = 'small' | 'medium' | 'large';

export const PAGE_DIMENSIONS: Record<PageSize, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};
export const FONT_PT: Record<FontSize, number> = { small: 10, medium: 12, large: 14 };
/** ~2 cm on every side; the footer sits inside the bottom margin. */
export const MARGIN_PT = 56;
export const FOOTER_PT = 9;
const LINE_HEIGHT = 1.4;
const TITLE_SCALE = 1.5;

/** Width of `text` in points at `size`. */
export type Measure = (text: string, size: number, bold: boolean) => number;

export type PlacedLine = { text: string; x: number; y: number; size: number; bold: boolean };

export type Layout = { width: number; height: number; pages: PlacedLine[][] };

// Typographic characters mapped to plain ASCII so the output looks clean everywhere.
const REPLACEMENTS: Record<string, string> = {
  '\t': '    ',
  '\u00A0': ' ', // no-break space
  '\u2002': ' ',
  '\u2003': ' ',
  '\u2007': ' ',
  '\u2009': ' ',
  '\u202F': ' ',
  '\u2010': '-',
  '\u2011': '-',
  '\u2012': '-',
  '\u2013': '-', // en dash
  '\u2014': '-', // em dash
  '\u2015': '-',
  '\u2212': '-', // minus sign
  '\u2018': "'",
  '\u2019': "'",
  '\u201A': "'",
  '\u201B': "'",
  '\u2032': "'",
  '\u201C': '"',
  '\u201D': '"',
  '\u201E': '"',
  '\u201F': '"',
  '\u2033': '"',
  '\u2026': '...', // ellipsis
};

// Zero-width characters, variation selectors, skin-tone modifiers, tags, soft hyphen:
// dropped so an emoji with modifiers becomes a single '?'.
const INVISIBLE =
  /[\u{00AD}\u{200B}\u{200C}\u{2060}\u{FE00}-\u{FE0F}\u{FEFF}\u{1F3FB}-\u{1F3FF}\u{E0000}-\u{E01EF}]/gu;

const ZWJ = '\u200D';

/**
 * Normalizes line endings and typography, and replaces every character the
 * font cannot draw with '?'. Returns how many characters were replaced.
 */
export function sanitize(
  input: string,
  supported: ReadonlySet<number>,
): { text: string; replaced: number } {
  const normalized = input.normalize('NFC').replace(/\r\n?/g, '\n').replace(INVISIBLE, '');
  let text = '';
  let replaced = 0;
  let joined = false; // previous char was a zero-width joiner after a replaced char
  for (const ch of normalized) {
    const cp = ch.codePointAt(0) ?? 0;
    const wasJoined = joined;
    joined = false;
    if (ch === ZWJ) {
      joined = text.endsWith('?');
      continue;
    }
    if (ch === '\n') text += ch;
    else if (REPLACEMENTS[ch] !== undefined) text += REPLACEMENTS[ch];
    else if (cp < 0x20 || (cp >= 0x7f && cp < 0xa0))
      continue; // control characters
    else if (supported.has(cp)) text += ch;
    else if (!wasJoined) {
      // A joined emoji sequence (e.g. a family) collapses into one '?'.
      text += '?';
      replaced++;
    }
  }
  return { text, replaced };
}

/** Greedy word wrap of one paragraph. Words wider than a line are split by character. */
export function wrapLine(
  line: string,
  maxWidth: number,
  size: number,
  bold: boolean,
  measure: Measure,
): string[] {
  // Each token keeps its leading spaces, so indentation and double spaces survive.
  const tokens = line.match(/ *\S+/g);
  if (!tokens) return [''];

  const out: string[] = [];
  let current = '';
  for (const raw of tokens) {
    const candidate = current + raw;
    if (measure(candidate, size, bold) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) out.push(current);
    const token = current ? raw.trimStart() : raw;
    current = '';
    if (measure(token, size, bold) <= maxWidth) {
      current = token;
      continue;
    }
    for (const ch of token) {
      if (current && measure(current + ch, size, bold) > maxWidth) {
        out.push(current);
        current = '';
      }
      current += ch;
    }
  }
  if (current) out.push(current);
  return out;
}

export function layoutPages(
  body: string,
  title: string,
  { pageSize, fontSize }: { pageSize: PageSize; fontSize: FontSize },
  measure: Measure,
): Layout {
  const [width, height] = PAGE_DIMENSIONS[pageSize];
  const maxWidth = width - 2 * MARGIN_PT;
  const top = height - MARGIN_PT;
  const size = FONT_PT[fontSize];

  const pages: PlacedLine[][] = [];
  let page: PlacedLine[] = [];
  let y = top; // top edge of the next line

  const place = (text: string, lineSize: number, bold: boolean, leading: number) => {
    if (y - leading < MARGIN_PT && page.length) {
      pages.push(page);
      page = [];
      y = top;
    }
    // Blank lines at the top of a new page would just look like a gap.
    if (!text && !page.length && pages.length) return;
    page.push({ text, x: MARGIN_PT, y: y - lineSize, size: lineSize, bold });
    y -= leading;
  };

  if (title) {
    const titleSize = size * TITLE_SCALE;
    for (const line of wrapLine(title, maxWidth, titleSize, true, measure)) {
      place(line, titleSize, true, titleSize * 1.3);
    }
    y -= size * LINE_HEIGHT;
  }

  const paragraphs = body.replace(/^\n+/, '').trimEnd();
  if (paragraphs) {
    for (const paragraph of paragraphs.split('\n')) {
      for (const line of wrapLine(paragraph, maxWidth, size, false, measure)) {
        place(line, size, false, size * LINE_HEIGHT);
      }
    }
  }

  pages.push(page);
  return { width, height, pages };
}

/** A safe file name from the user's title, or 'notes'. */
export function fileBaseName(title: string): string {
  const clean = title
    .replace(/[\\/:*?"<>|\u0000-\u001F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
    .trim();
  return clean || 'notes';
}
