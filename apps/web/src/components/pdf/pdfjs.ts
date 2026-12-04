/**
 * Page previews with pdf.js. pdf.js itself is loaded on first use (its own chunk), and it
 * parses in its own worker, so opening a big PDF never blocks the page.
 *
 * Privacy: the file is handed over as bytes. No cMap/font/wasm URLs are set, so pdf.js
 * fetches nothing; fonts that aren't embedded fall back to system fonts.
 */
import type { PDFDocumentProxy } from 'pdfjs-dist';
// Vite copies the worker into the build and gives back its URL.
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export type PdfPreviewDoc = PDFDocumentProxy;

type PdfJs = typeof import('pdfjs-dist');

let pdfjsPromise: Promise<PdfJs> | null = null;

function loadPdfJs(): Promise<PdfJs> {
  pdfjsPromise ??= import('pdfjs-dist').then(
    (pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
      return pdfjs;
    },
    (e: unknown) => {
      // Let a later attempt retry (e.g. after a flaky connection).
      pdfjsPromise = null;
      throw e;
    },
  );
  return pdfjsPromise;
}

/** The PDF needs a password to preview (or the one given was wrong). */
export class PreviewPasswordError extends Error {
  constructor(readonly wrongPassword: boolean) {
    super(wrongPassword ? 'Wrong password. Try again.' : 'This PDF is password-protected.');
    this.name = 'PreviewPasswordError';
  }
}

/**
 * Opens `file` for previews. Throws `PreviewPasswordError` when it needs a password.
 * Call `closePreview(doc)` when done with it.
 */
export async function openPreview(file: Blob, password?: string): Promise<PdfPreviewDoc> {
  const pdfjs = await loadPdfJs();
  // pdf.js transfers this buffer to its worker, so read a fresh copy every time.
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data, password, enableXfa: false, verbosity: 0 });
  try {
    return await task.promise;
  } catch (e) {
    if (e instanceof pdfjs.PasswordException || (e as Error)?.name === 'PasswordException') {
      const code = (e as { code?: number }).code;
      throw new PreviewPasswordError(code === pdfjs.PasswordResponses.INCORRECT_PASSWORD);
    }
    throw new Error('Could not read this PDF. It may be damaged.');
  }
}

/** Frees the document and its rendered thumbnails. */
export function closePreview(doc: PdfPreviewDoc): void {
  closed.add(doc);
  const cache = caches.get(doc);
  if (cache) {
    for (const url of cache.values()) URL.revokeObjectURL(url);
    caches.delete(doc);
  }
  void doc.loadingTask.destroy();
}

// ---- Thumbnails -------------------------------------------------------------------------

/** Thumbnail width in CSS pixels (rendered at up to 2× for sharp screens). */
export const THUMB_WIDTH = 160;

/** Rendered thumbnails (JPEG object URLs) by document and 0-based page index. */
const caches = new WeakMap<PdfPreviewDoc, Map<number, string>>();
/** Closed documents: a render that finishes after closing must not cache a new URL. */
const closed = new WeakSet<PdfPreviewDoc>();

type Request = {
  doc: PdfPreviewDoc;
  index: number;
  signal: AbortSignal;
  resolve: (url: string) => void;
  reject: (e: unknown) => void;
};

/** pdf.js renders pages one by one anyway; two at a time keeps it busy without a backlog. */
const MAX_ACTIVE = 2;
const queue: Request[] = [];
let active = 0;

const abortError = () => new DOMException('Thumbnail no longer needed', 'AbortError');

/** The thumbnail if it has been rendered already. */
export function cachedThumbnail(doc: PdfPreviewDoc, index: number): string | undefined {
  return caches.get(doc)?.get(index);
}

/**
 * Renders page `index` (0-based) as a small JPEG and resolves with its object URL.
 * Requests wait in a queue; the newest runs first (what's on screen now), and aborting a
 * request that hasn't started drops it, so scrolling past 500 pages doesn't render them all.
 */
export function renderThumbnail(
  doc: PdfPreviewDoc,
  index: number,
  signal: AbortSignal,
): Promise<string> {
  const cached = cachedThumbnail(doc, index);
  if (cached) return Promise.resolve(cached);
  if (signal.aborted || closed.has(doc)) return Promise.reject(abortError());
  return new Promise((resolve, reject) => {
    queue.push({ doc, index, signal, resolve, reject });
    pump();
  });
}

function pump() {
  while (active < MAX_ACTIVE && queue.length > 0) {
    const request = queue.pop()!;
    if (request.signal.aborted) {
      request.reject(abortError());
      continue;
    }
    active++;
    draw(request.doc, request.index)
      .then(request.resolve, request.reject)
      .finally(() => {
        active--;
        pump();
      });
  }
}

async function draw(doc: PdfPreviewDoc, index: number): Promise<string> {
  const cached = cachedThumbnail(doc, index);
  if (cached) return cached;
  const page = await doc.getPage(index + 1);
  try {
    const base = page.getViewport({ scale: 1 });
    const pixelRatio = Math.min(2, globalThis.devicePixelRatio || 1);
    // Fit the width, but keep very tall pages (receipts) to a sane height.
    const scale = Math.min(
      (THUMB_WIDTH * pixelRatio) / base.width,
      (THUMB_WIDTH * 2 * pixelRatio) / base.height,
    );
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    await page.render({ canvas, viewport }).promise;
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.8));
    // Free the bitmap now; only the small JPEG is kept.
    canvas.width = 0;
    canvas.height = 0;
    if (!blob) throw new Error('Could not draw this page.');
    if (closed.has(doc)) throw abortError();
    const url = URL.createObjectURL(blob);
    let cache = caches.get(doc);
    if (!cache) {
      cache = new Map();
      caches.set(doc, cache);
    }
    cache.set(index, url);
    return url;
  } finally {
    page.cleanup();
  }
}
