import { countWords } from '@everything/calc/text';

export type TextSummary = {
  /** Text of the pages that have any, separated by a blank line. */
  text: string;
  /** Pages read so far (all of them unless cancelled). */
  pagesRead: number;
  textPages: number;
  /** Pages without a text layer: usually scans, which would need OCR. */
  emptyPages: number;
};

/** Joins per-page text-layer results the way the app does. */
export function summarizePages(pageTexts: readonly string[]): TextSummary {
  const withText = pageTexts.filter((t) => t.length > 0);
  return {
    text: withText.join('\n\n'),
    pagesRead: pageTexts.length,
    textPages: withText.length,
    emptyPages: pageTexts.length - withText.length,
  };
}

/** "3 pages · 120 words · 800 characters" */
export function textStats(text: string, pageCount: number): string {
  const words = countWords(text);
  const pages = `${pageCount} page${pageCount === 1 ? '' : 's'}`;
  return `${pages} · ${words} word${words === 1 ? '' : 's'} · ${text.length} characters`;
}
