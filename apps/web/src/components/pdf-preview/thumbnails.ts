/**
 * Page thumbnails rendered with pdf.js (web-only; `@everything/pdf` doesn't render pages).
 * pdf.js is imported on first use, so a tool's chunk only pays for it once a PDF is open.
 * Nothing is fetched: no CMaps or font URLs are given, so pdf.js stays offline.
 */

/** A rendered page: an object URL plus its displayed size (after /Rotate), in pixels. */
export type PageThumb = { url: string; width: number; height: number };

let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null;

function loadPdfjs() {
  pdfjsPromise ??= Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]).then(([pdfjs, worker]) => {
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    return pdfjs;
  });
  return pdfjsPromise;
}

/**
 * Renders every page of `file` at `width` px wide, calling `onThumb` as each one is ready
 * (so the grid fills in). Stops quietly when `signal` aborts. Throws if pdf.js can't open
 * the file; callers fall back to blank pages.
 */
export async function renderThumbnails(
  file: Blob,
  {
    password,
    width,
    signal,
    onThumb,
  }: {
    password?: string;
    width: number;
    signal: AbortSignal;
    onThumb: (index: number, thumb: PageThumb) => void;
  },
): Promise<void> {
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data, password, enableXfa: false });
  const onAbort = () => void task.destroy();
  signal.addEventListener('abort', onAbort);
  try {
    const doc = await task.promise;
    for (let i = 1; i <= doc.numPages; i++) {
      if (signal.aborted) return;
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: width / base.width });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      await page.render({ canvas, viewport }).promise;
      page.cleanup();
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.85),
      );
      if (!blob || signal.aborted) return;
      onThumb(i - 1, {
        url: URL.createObjectURL(blob),
        width: base.width,
        height: base.height,
      });
    }
  } finally {
    signal.removeEventListener('abort', onAbort);
    void task.destroy();
  }
}
