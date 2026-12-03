import type { OcrBlock } from './engine';

/**
 * OCR keeps the visual line breaks, which split sentences mid-way. This joins the
 * lines inside each block into one paragraph (re-joining words hyphenated across lines)
 * and separates blocks with a blank line.
 */
export function asParagraphs(blocks: readonly OcrBlock[]): string {
  return blocks
    .map((block) =>
      block.lines
        .map((l) => l.trim())
        .filter(Boolean)
        .reduce((acc, line) => {
          if (!acc) return line;
          return /[A-Za-z]-$/.test(acc) ? acc.slice(0, -1) + line : `${acc} ${line}`;
        }, ''),
    )
    .filter(Boolean)
    .join('\n\n');
}

export function wordCount(text: string): number {
  const words = text.trim().split(/\s+/);
  return words[0] === '' ? 0 : words.length;
}
