import {
  dragCrop,
  orientedSize,
  type CropHandle,
  type CropRect,
  type Transform,
} from '@everything/media/image/edit';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';

import type { PreviewBitmap } from '../../lib/usePreviewBitmap';
import { drawEdited } from './lib/render';

type Props = {
  preview: PreviewBitmap;
  transform: Transform;
  /** In rotated-image pixels. */
  crop: CropRect;
  /** Lock the box to this width / height; only corner handles then. */
  ratio?: number;
  onCrop: (crop: CropRect) => void;
  disabled?: boolean;
};

const MAX_HEIGHT = 480;

const CORNERS: CropHandle[] = ['nw', 'ne', 'se', 'sw'];
const EDGES: CropHandle[] = ['n', 'e', 's', 'w'];

/** Where each handle sits on the box, as CSS percentages, and its resize cursor. */
const HANDLE_STYLE: Record<
  Exclude<CropHandle, 'move'>,
  { left: string; top: string; cursor: string }
> = {
  nw: { left: '0%', top: '0%', cursor: 'nwse-resize' },
  n: { left: '50%', top: '0%', cursor: 'ns-resize' },
  ne: { left: '100%', top: '0%', cursor: 'nesw-resize' },
  e: { left: '100%', top: '50%', cursor: 'ew-resize' },
  se: { left: '100%', top: '100%', cursor: 'nwse-resize' },
  s: { left: '50%', top: '100%', cursor: 'ns-resize' },
  sw: { left: '0%', top: '100%', cursor: 'nesw-resize' },
  w: { left: '0%', top: '50%', cursor: 'ew-resize' },
};

/**
 * The rotated/flipped photo on a canvas with a crop box on top. Drag the box to move it, drag
 * a handle to resize it (pointer events, so mouse, touch and pen all work). With the box
 * focused, arrow keys move it and Shift + arrows resize it.
 */
export function CropCanvas({ preview, transform, crop, ratio, onCrop, disabled }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ handle: CropHandle; x: number; y: number; start: CropRect } | null>(null);
  const [boxWidth, setBoxWidth] = useState(0);

  const o = orientedSize(preview.width, preview.height, transform.rotation);
  const scale = boxWidth > 0 ? Math.min(boxWidth / o.width, MAX_HEIGHT / o.height) : 0;
  const dispW = Math.max(1, Math.round(o.width * scale));
  const dispH = Math.max(1, Math.round(o.height * scale));

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setBoxWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx || scale <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    el.width = Math.round(dispW * dpr);
    el.height = Math.round(dispH * dpr);
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, el.width, el.height);
    const whole = { originX: 0, originY: 0, width: o.width, height: o.height };
    drawEdited(
      ctx,
      preview.bitmap,
      preview.width,
      preview.height,
      transform,
      whole,
      el.width,
      el.height,
    );
  }, [preview, transform, scale, dispW, dispH, o.width, o.height]);

  const begin = (e: PointerEvent<HTMLElement>, handle: CropHandle) => {
    if (disabled || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { handle, x: e.clientX, y: e.clientY, start: crop };
  };

  const move = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || scale <= 0) return;
    const dx = (e.clientX - d.x) / scale;
    const dy = (e.clientY - d.y) / scale;
    onCrop(dragCrop(d.start, d.handle, dx, dy, o.width, o.height, ratio));
  };

  const end = () => {
    drag.current = null;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const dir: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const d = dir[e.key];
    if (!d || disabled) return;
    e.preventDefault();
    const step = Math.max(1, Math.round(Math.max(o.width, o.height) / 100));
    const [dx, dy] = [d[0] * step, d[1] * step];
    if (e.shiftKey) {
      // With a ratio only corners resize: grow/shrink from the bottom-right corner.
      const k = ratio ? dx || dy : 0;
      onCrop(dragCrop(crop, 'se', ratio ? k : dx, ratio ? k : dy, o.width, o.height, ratio));
    } else {
      onCrop(dragCrop(crop, 'move', dx, dy, o.width, o.height, ratio));
    }
  };

  const handles = ratio ? CORNERS : [...CORNERS, ...EDGES];

  return (
    <div ref={wrap} className="flex w-full justify-center">
      {scale > 0 ? (
        <div
          className="relative overflow-hidden rounded-lg bg-zinc-100 select-none dark:bg-zinc-900"
          style={{ width: dispW, height: dispH, touchAction: 'none' }}
        >
          <canvas
            ref={canvas}
            aria-hidden="true"
            className="block"
            style={{ width: dispW, height: dispH }}
          />
          <div
            role="group"
            tabIndex={disabled ? -1 : 0}
            aria-label={`Crop area, ${crop.width} by ${crop.height} pixels. Arrow keys move it, Shift and arrow keys resize it.`}
            onPointerDown={(e) => begin(e, 'move')}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            onKeyDown={onKeyDown}
            className="absolute cursor-move border-2 border-white outline-none focus-visible:border-indigo-400"
            style={{
              left: crop.originX * scale,
              top: crop.originY * scale,
              width: crop.width * scale,
              height: crop.height * scale,
              boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.5)',
            }}
          >
            {/* Rule-of-thirds guides. */}
            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }, (_, i) => (
                <div key={i} className="border border-white/25" />
              ))}
            </div>
            {handles.map((h) => {
              const s = HANDLE_STYLE[h as Exclude<CropHandle, 'move'>];
              return (
                <span
                  key={h}
                  aria-hidden="true"
                  onPointerDown={(e) => begin(e, h)}
                  onPointerMove={move}
                  onPointerUp={end}
                  onPointerCancel={end}
                  className="absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-indigo-600 bg-white shadow"
                  style={{ left: s.left, top: s.top, cursor: s.cursor }}
                />
              );
            })}
          </div>
        </div>
      ) : (
        <div style={{ height: 200 }} />
      )}
    </div>
  );
}
