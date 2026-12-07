/** Text search over a PDF's pages (pdf.js text content), page by page. */
import type { PdfPreviewDoc } from '../../../components/pdf';

export type SearchMatch = { page: number; snippet: string };

/** Zoom steps, relative to "fit width". */
export const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3] as const;

/** The next zoom step up (`dir` 1) or down (-1) from `zoom`. */
export function stepZoom(zoom: number, dir: 1 | -1): number {
  const next = dir > 0 ? ZOOMS.find((z) => z > zoom) : [...ZOOMS].reverse().find((z) => z < zoom);
  return next ?? zoom;
}

/** Text around the first match of `query` (already lower-case) in `text`, or null. */
export function findSnippet(text: string, query: string, context = 40): string | null {
  const at = text.toLowerCase().indexOf(query);
  if (at < 0 || !query) return null;
  const start = Math.max(0, at - context);
  const end = Math.min(text.length, at + query.length + context);
  return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
}

/** A page's text with whitespace collapsed (cached in `cache`, by page). */
async function pageText(
  doc: PdfPreviewDoc,
  index: number,
  cache: Map<number, string>,
): Promise<string> {
  const known = cache.get(index);
  if (known !== undefined) return known;
  const page = await doc.getPage(index + 1);
  try {
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ');
    cache.set(index, text);
    return text;
  } finally {
    page.cleanup();
  }
}

/** Every page containing `query` (case-insensitive), in order. Stops when `signal` fires. */
export async function searchPdf(
  doc: PdfPreviewDoc,
  query: string,
  options: {
    cache: Map<number, string>;
    signal: AbortSignal;
    onProgress: (done: number, total: number) => void;
  },
): Promise<SearchMatch[]> {
  const q = query.trim().replace(/\s+/g, ' ').toLowerCase();
  const matches: SearchMatch[] = [];
  for (let i = 0; i < doc.numPages; i++) {
    if (options.signal.aborted) break;
    const snippet = findSnippet(await pageText(doc, i, options.cache), q);
    if (snippet !== null) matches.push({ page: i, snippet });
    options.onProgress(i + 1, doc.numPages);
  }
  return matches;
}
