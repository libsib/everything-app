import { useEffect, useRef, useState } from 'react';

import { useInView } from '../../components/docs';
import type { PdfPreviewDoc } from '../../components/pdf';

/** Larger canvases are slow and can fail on phones; very zoomed pages get a bit softer. */
const MAX_CANVAS_PIXELS = 16_000_000;

type Props = {
  doc: PdfPreviewDoc;
  index: number;
  /** CSS width of the page. */
  width: number;
  /** Height / width to use until the page's own size is known. */
  fallbackRatio: number;
  scrollRoot: Element | null;
  pages: number;
};

/**
 * One page: a placeholder of the right size, drawn on a canvas only while it is near the
 * screen. Far-away pages give their canvas back, so 500-page PDFs don't run out of memory.
 * A new zoom draws into a fresh canvas and swaps it in, so the old one shows until then.
 */
export function PdfPage({ doc, index, width, fallbackRatio, scrollRoot, pages }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const near = useInView(ref, scrollRoot, '1200px 0px');
  const [ratio, setRatio] = useState<number | null>(null);

  useEffect(() => {
    const box = holder.current;
    if (!box) return;
    if (!near) {
      freeCanvases(box);
      return;
    }
    let cancelled = false;
    let task: { cancel: () => void } | null = null;
    // Wait a moment, so fast scrolling and resizing don't start renders that are thrown away.
    const timer = setTimeout(async () => {
      let page;
      try {
        page = await doc.getPage(index + 1);
      } catch {
        return; // The document was closed.
      }
      if (cancelled) return;
      try {
        const base = page.getViewport({ scale: 1 });
        setRatio(base.height / base.width);
        const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
        let scale = (width * dpr) / base.width;
        const pixels = base.width * base.height * scale * scale;
        if (pixels > MAX_CANVAS_PIXELS) scale *= Math.sqrt(MAX_CANVAS_PIXELS / pixels);
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        canvas.className = 'block size-full';
        const render = page.render({ canvas, viewport });
        task = render;
        await render.promise;
        if (cancelled) {
          canvas.width = 0;
          canvas.height = 0;
          return;
        }
        freeCanvases(box);
        box.append(canvas);
      } catch {
        // Cancelled, or a page pdf.js can't draw: the blank placeholder stays.
      } finally {
        page.cleanup();
      }
    }, 80);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      task?.cancel();
    };
  }, [near, width, doc, index]);

  useEffect(() => {
    const box = holder.current;
    return () => {
      if (box) freeCanvases(box);
    };
  }, []);

  return (
    <div
      ref={ref}
      data-page={index}
      role="img"
      aria-label={`Page ${index + 1} of ${pages}`}
      className="mx-auto bg-white shadow-sm ring-1 ring-zinc-200 dark:ring-zinc-800"
      style={{ width, height: Math.round(width * (ratio ?? fallbackRatio)) }}
    >
      <div ref={holder} className="size-full" />
    </div>
  );
}

function freeCanvases(box: HTMLElement) {
  for (const c of box.querySelectorAll('canvas')) {
    c.width = 0;
    c.height = 0;
  }
  box.replaceChildren();
}
