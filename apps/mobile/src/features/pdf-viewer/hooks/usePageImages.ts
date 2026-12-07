import { useCallback, useEffect, useReducer, useRef } from 'react';

import { deleteFile } from '@/core/media';
import { renderPdfPage } from '@/core/pdf';

export type PageImage = { uri: string; width: number } | { failed: true };

/** Pages rendered around the visible ones; images further away are dropped to save memory. */
const AHEAD = 2;
const KEEP = 6;

/**
 * Renders pages to images with the native renderer, one at a time, only near what's on screen,
 * and again at a higher resolution after zooming in.
 */
export function usePageImages(uri: string, count: number, targetWidth: number) {
  const images = useRef(new Map<number, PageImage>());
  const wanted = useRef<number[]>([]);
  const target = useRef(targetWidth);
  const running = useRef(false);
  const alive = useRef(true);
  const [, repaint] = useReducer((n: number) => n + 1, 0);

  const pump = useCallback(async () => {
    const needsRender = (i: number) => {
      const img = images.current.get(i);
      return !img || (!('failed' in img) && img.width < target.current * 0.9);
    };
    if (running.current) return;
    running.current = true;
    try {
      for (;;) {
        const next = wanted.current.find(needsRender);
        if (next === undefined || !alive.current) break;
        let img: PageImage;
        try {
          const r = await renderPdfPage(uri, next, { quality: 85, maxWidth: target.current });
          img = { uri: r.uri, width: r.width };
        } catch {
          img = { failed: true };
        }
        if (!alive.current) {
          if ('uri' in img) deleteFile(img.uri);
          break;
        }
        const old = images.current.get(next);
        images.current.set(next, img);
        if (old && 'uri' in old) deleteFile(old.uri);
        repaint();
      }
    } finally {
      running.current = false;
    }
  }, [uri]);

  /** Tell the renderer which pages are on screen. */
  const show = useCallback(
    (first: number, last: number) => {
      const near: number[] = [];
      for (let i = first; i <= last; i++) near.push(i);
      for (let d = 1; d <= AHEAD; d++) near.push(last + d, first - d);
      wanted.current = near.filter((i) => i >= 0 && i < count);
      for (const [i, img] of images.current) {
        if (i < first - KEEP || i > last + KEEP) {
          if ('uri' in img) deleteFile(img.uri);
          images.current.delete(i);
        }
      }
      void pump();
    },
    [pump, count],
  );

  useEffect(() => {
    target.current = targetWidth;
    void pump();
  }, [targetWidth, pump]);

  useEffect(() => {
    alive.current = true;
    const map = images.current;
    return () => {
      alive.current = false;
      for (const img of map.values()) if ('uri' in img) deleteFile(img.uri);
      map.clear();
    };
  }, [uri]);

  return { get: (i: number) => images.current.get(i), show };
}
