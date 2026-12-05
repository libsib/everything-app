/**
 * Page previews with pdf.js. pdf.js itself is loaded on first use (its own chunk), and it
 * parses in its own worker, so opening a big PDF never blocks the page.
 *
 * Privacy: the file is handed over as bytes. No cMap/font/wasm URLs are set, so pdf.js
 * fetches nothing; fonts that aren't embedded fall back to system fonts.
 */
import { pageRenderSize } from '@everything/pdf/page-images';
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

/** Rendered thumbnails (JPEG object URLs) by document, then by `${index}@${width}`. */
const caches = new WeakMap<PdfPreviewDoc, Map<string, string>>();
const cacheKey = (index: number, width: number) => `${index}@${width}`;
/** Closed documents: a render that finishes after closing must not cache a new URL. */
const closed = new WeakSet<PdfPreviewDoc>();

type Request = {
  doc: PdfPreviewDoc;
  index: number;
  width: number;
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
export function cachedThumbnail(
  doc: PdfPreviewDoc,
  index: number,
  width = THUMB_WIDTH,
): string | undefined {
  return caches.get(doc)?.get(cacheKey(index, width));
}

/**
 * Renders page `index` (0-based) as a small JPEG, `width` CSS pixels wide (default
 * `THUMB_WIDTH`), and resolves with its object URL. It stays cached until `closePreview`.
 * Requests wait in a queue; the newest runs first (what's on screen now), and aborting a
 * request that hasn't started drops it, so scrolling past 500 pages doesn't render them all.
 */
export function renderThumbnail(
  doc: PdfPreviewDoc,
  index: number,
  signal: AbortSignal,
  width = THUMB_WIDTH,
): Promise<string> {
  const cached = cachedThumbnail(doc, index, width);
  if (cached) return Promise.resolve(cached);
  if (signal.aborted || closed.has(doc)) return Promise.reject(abortError());
  return new Promise((resolve, reject) => {
    queue.push({ doc, index, width, signal, resolve, reject });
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
    draw(request.doc, request.index, request.width)
      .then(request.resolve, request.reject)
      .finally(() => {
        active--;
        pump();
      });
  }
}

async function draw(doc: PdfPreviewDoc, index: number, width: number): Promise<string> {
  const cached = cachedThumbnail(doc, index, width);
  if (cached) return cached;
  const page = await doc.getPage(index + 1);
  try {
    const base = page.getViewport({ scale: 1 });
    const pixelRatio = Math.min(2, globalThis.devicePixelRatio || 1);
    // Fit the width, but keep very tall pages (receipts) to a sane height.
    const scale = Math.min(
      (width * pixelRatio) / base.width,
      (width * 2 * pixelRatio) / base.height,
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
    cache.set(cacheKey(index, width), url);
    return url;
  } finally {
    page.cleanup();
  }
}

// ---- Full-size page images -------------------------------------------------------------

export type PageImageOptions = {
  /** Output width in pixels (very tall pages get less, see `pageRenderSize`). */
  maxWidth: number;
  mime: 'image/jpeg' | 'image/png';
  /** JPEG quality 0..1 (ignored for PNG). */
  quality?: number;
  signal?: AbortSignal;
  /** Draws on top of the rendered page before it is encoded (e.g. burned-in redactions). */
  overlay?: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
};

/**
 * Renders page `index` (0-based) as a full-size image (not cached, unlike thumbnails).
 * One canvas per call, emptied right after encoding, so rendering pages one after another
 * keeps only the encoded files in memory. Rejects with an AbortError when `signal` fires.
 */
export async function renderPageImage(
  doc: PdfPreviewDoc,
  index: number,
  { maxWidth, mime, quality, signal, overlay }: PageImageOptions,
): Promise<Blob> {
  if (signal?.aborted) throw abortError();
  const page = await doc.getPage(index + 1);
  const canvas = document.createElement('canvas');
  try {
    const base = page.getViewport({ scale: 1 });
    const size = pageRenderSize(base.width, base.height, maxWidth);
    const viewport = page.getViewport({ scale: size.scale });
    canvas.width = size.width;
    canvas.height = size.height;
    const task = page.render({ canvas, viewport });
    const onAbort = () => task.cancel();
    signal?.addEventListener('abort', onAbort);
    try {
      await task.promise;
    } catch (e) {
      if (signal?.aborted) throw abortError();
      throw e;
    } finally {
      signal?.removeEventListener('abort', onAbort);
    }
    if (signal?.aborted) throw abortError();
    if (overlay) {
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error(`Could not draw page ${index + 1}.`);
      overlay(ctx, canvas.width, canvas.height);
    }
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, mime, quality));
    if (!blob) throw new Error(`Could not draw page ${index + 1}. It may be too large.`);
    return blob;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    page.cleanup();
  }
}

// ---- Page size ----------------------------------------------------------------------------

/** A page's displayed size in PDF points (after its /Rotate). */
export type PageSize = { width: number; height: number };

/** Size of page `index` (0-based) as displayed, e.g. to lay out an overlay on its image. */
export async function pageSize(doc: PdfPreviewDoc, index: number): Promise<PageSize> {
  const page = await doc.getPage(index + 1);
  const { width, height } = page.getViewport({ scale: 1 });
  return { width, height };
}
