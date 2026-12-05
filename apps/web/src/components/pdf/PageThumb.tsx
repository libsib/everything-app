import { useEffect, useRef, useState } from 'react';

import { Icon } from '../Icon';
import { cachedThumbnail, renderThumbnail, type PdfPreviewDoc } from './pdfjs';

type Props = {
  /** null shows a blank page (e.g. while the document opens). */
  doc: PdfPreviewDoc | null;
  /** 0-based page of `doc`. */
  index: number;
  /** Extra clockwise rotation to show (e.g. a pending rotate), in degrees. */
  rotation?: number;
};

/**
 * One page preview, rendered only while it's on (or near) the screen, so a 500-page PDF
 * stays smooth. Fills its parent; give the parent a size (e.g. `aspect-[3/4]`).
 */
export function PageThumb({ doc, index, rotation = 0 }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [rendered, setRendered] = useState<{
    doc: PdfPreviewDoc;
    index: number;
    url: string | null;
  } | null>(null);

  const mine = doc && rendered?.doc === doc && rendered.index === index ? rendered : null;
  const url = mine?.url ?? (doc && cachedThumbnail(doc, index)) ?? null;
  const failed = !doc || (mine !== null && mine.url === null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !doc || cachedThumbnail(doc, index)) return;
    let controller: AbortController | null = null;
    let done = false;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting);
        if (visible && !controller && !done) {
          const c = new AbortController();
          controller = c;
          renderThumbnail(doc, index, c.signal).then(
            (u) => {
              done = true;
              observer.disconnect();
              setRendered({ doc, index, url: u });
            },
            (e: unknown) => {
              if (c.signal.aborted || (e as Error)?.name === 'AbortError') return;
              done = true;
              observer.disconnect();
              setRendered({ doc, index, url: null });
            },
          );
        } else if (!visible && controller) {
          // Scrolled away before its turn: drop the request (re-queued if it comes back).
          controller.abort();
          controller = null;
        }
      },
      { rootMargin: '400px 0px' },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      controller?.abort();
    };
  }, [doc, index]);

  const sideways = rotation % 180 !== 0;
  return (
    <div ref={ref} className="flex size-full items-center justify-center overflow-hidden">
      {url ? (
        <img
          src={url}
          alt=""
          draggable={false}
          className="max-h-full max-w-full bg-white shadow-sm ring-1 ring-zinc-200 transition-transform duration-200 dark:ring-zinc-700"
          style={
            rotation ? { transform: `rotate(${rotation}deg)${sideways ? ' scale(0.75)' : ''}` } : {}
          }
        />
      ) : failed ? (
        <Icon name="file-outline" size={32} className="text-zinc-400" />
      ) : (
        <span className="size-full animate-pulse rounded bg-zinc-100 dark:bg-zinc-800" />
      )}
    </div>
  );
}
