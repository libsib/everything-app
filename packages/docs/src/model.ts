/**
 * The one document model every reader produces and every renderer draws. It is deliberately
 * small: text with bold/italic/code, headings, lists, quotes, code blocks, tables and images.
 * Source HTML is never kept or rendered, so a book's scripts, styles and remote links can't
 * run or load anything; links survive only as plain text.
 */

/** A piece of text with one style. */
export type Run = { text: string; bold?: boolean; italic?: boolean; code?: boolean };

export type Block =
  | { kind: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; runs: Run[] }
  | { kind: 'paragraph'; runs: Run[] }
  /** `depth` 0 is a top-level item. `marker` is "•" or "1." etc., already worked out. */
  | { kind: 'list-item'; depth: number; marker: string; runs: Run[] }
  | { kind: 'quote'; runs: Run[] }
  | { kind: 'code'; text: string }
  /** First row is the header when `header` is true. Cells are plain text. */
  | { kind: 'table'; rows: string[][]; header: boolean }
  /** `src` is a key into `Doc.resources`. */
  | { kind: 'image'; src: string; alt: string }
  | { kind: 'rule' };

/** A chapter (EPUB), the whole document (Word, Markdown) or a page (comic). */
export type Section = { title: string; blocks: Block[] };

/** An embedded file (image) a block refers to. */
export type Resource = { bytes: Uint8Array; mime: string };

export type DocKind = 'epub' | 'docx' | 'markdown' | 'html' | 'text' | 'cbz';

export type Doc = {
  kind: DocKind;
  title: string;
  author?: string;
  sections: Section[];
  resources: Map<string, Resource>;
};

/** A plain run list from a string. */
export const plain = (text: string): Run[] => (text ? [{ text }] : []);

/** The visible text of some runs. */
export const runsText = (runs: readonly Run[]): string => runs.map((r) => r.text).join('');

/** Adjacent runs with the same style merged, whitespace collapsed, ends trimmed. */
export function tidyRuns(runs: readonly Run[], { keepSpaces = false } = {}): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    const text = keepSpaces ? r.text : r.text.replace(/\s+/g, ' ');
    if (!text) continue;
    const last = out[out.length - 1];
    if (
      last &&
      !!last.bold === !!r.bold &&
      !!last.italic === !!r.italic &&
      !!last.code === !!r.code
    ) {
      last.text += text;
    } else {
      const next: Run = { text };
      if (r.bold) next.bold = true;
      if (r.italic) next.italic = true;
      if (r.code) next.code = true;
      out.push(next);
    }
  }
  if (keepSpaces) return out;
  // Collapse spaces across run borders, then trim the ends.
  for (let i = 1; i < out.length; i++) {
    if (out[i - 1].text.endsWith(' ') && out[i].text.startsWith(' ')) {
      out[i].text = out[i].text.slice(1);
    }
  }
  if (out.length) {
    out[0].text = out[0].text.trimStart();
    out[out.length - 1].text = out[out.length - 1].text.trimEnd();
  }
  return out.filter((r) => r.text);
}

/** Total number of characters of text, for progress and "empty document" checks. */
export function docTextLength(doc: Doc): number {
  let n = 0;
  for (const s of doc.sections) {
    for (const b of s.blocks) {
      if ('runs' in b) n += runsText(b.runs).length;
      else if (b.kind === 'code') n += b.text.length;
      else if (b.kind === 'table') n += b.rows.reduce((a, r) => a + r.join('').length, 0);
    }
  }
  return n;
}

export class DocError extends Error {}
