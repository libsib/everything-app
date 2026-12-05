import type { Size } from '@everything/media/image/resize';
import { useEffect, useRef } from 'react';

import { drawPlan, type ResizePlan } from './lib/plan';

/** Longest side of the on-page preview, in CSS px. */
const PREVIEW_EDGE = 320;

type Props = {
  /** A (possibly downscaled) decode of the image whose full size is `src`. */
  bitmap: ImageBitmap;
  src: Size;
  plan: Extract<ResizePlan, { ok: true }>;
  background: string | null;
  caption: string;
};

/** A small drawing of the output's shape: crop, letterbox bars or stretch, as exported. */
export function ResizePreview({ bitmap, src, plan, background, caption }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { target } = plan;
  const scale = PREVIEW_EDGE / Math.max(target.width, target.height);
  const w = Math.max(1, Math.round(target.width * scale));
  const h = Math.max(1, Math.round(target.height * scale));

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, w, h);
    drawPlan(ctx, bitmap, src, plan.placement, scale, background, bitmap.width / src.width);
  }, [bitmap, src, plan, background, scale, w, h]);

  return (
    <figure className="flex flex-col items-center gap-2">
      <canvas
        ref={ref}
        style={{ width: w, height: h }}
        className="rounded-md border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900"
        aria-label="Preview of the resized image"
        role="img"
      />
      <figcaption className="text-xs text-zinc-500 dark:text-zinc-400">{caption}</figcaption>
    </figure>
  );
}
