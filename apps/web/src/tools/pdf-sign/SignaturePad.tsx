import {
  INK,
  INK_OPTIONS,
  PEN_WIDTH,
  strokePath,
  type InkColor,
  type Point,
  type Signature,
  type Stroke,
} from '@everything/pdf/sign/signature';
import { useEffect, useRef, useState, type PointerEvent } from 'react';

import { Button, Card, Segmented } from '../../components/ui';
import { beginStroke, extendStroke } from './lib/pad';

type Props = {
  initial: Signature | null;
  onDone: (signature: Signature) => void;
  onCancel: () => void;
};

/**
 * Draw-a-signature pad: a canvas driven by pointer events (mouse, pen or finger). Strokes are
 * kept as points in pad pixels, exactly what `@everything/pdf/sign` turns into vector paths.
 */
export function SignaturePad({ initial, onDone, onCancel }: Props) {
  const [strokes, setStrokes] = useState<Stroke[]>(() => initial?.strokes ?? []);
  const [color, setColor] = useState<InkColor>(() => initial?.color ?? 'black');
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [size, setSize] = useState({ width: 0, height: 0 });

  // Keep the canvas backing store matched to its CSS size and the screen's pixel density.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx || size.width === 0) return;
    const dpr = window.devicePixelRatio || 1;
    el.width = Math.round(size.width * dpr);
    el.height = Math.round(size.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);
    ctx.strokeStyle = INK[color].hex;
    ctx.lineWidth = PEN_WIDTH;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of strokes) ctx.stroke(new Path2D(strokePath(s)));
  }, [strokes, color, size]);

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    const rect = e.currentTarget.getBoundingClientRect();
    const p: Point = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    setStrokes((prev) => beginStroke(prev, p));
  };

  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    // Coalesced events give the full-resolution path on fast strokes.
    const rect = e.currentTarget.getBoundingClientRect();
    const coalesced = e.nativeEvent.getCoalescedEvents?.() ?? [];
    const points = (coalesced.length ? coalesced : [e]).map((c) => ({
      x: c.clientX - rect.left,
      y: c.clientY - rect.top,
    }));
    setStrokes((prev) => points.reduce(extendStroke, prev));
  };

  const stop = () => {
    drawing.current = false;
  };

  const empty = strokes.length === 0;

  return (
    <Card>
      <div>
        <h3 className="font-semibold">Draw your signature</h3>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Sign inside the box with a mouse, pen or finger.
        </p>
      </div>
      <div className="relative h-60 overflow-hidden rounded-lg border border-zinc-300 bg-white dark:border-zinc-700">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-6 bottom-14 left-6 border-b border-dashed border-slate-300"
        />
        <canvas
          ref={canvas}
          role="img"
          aria-label={empty ? 'Signature pad (empty)' : 'Signature pad with your signature'}
          className="absolute inset-0 size-full cursor-crosshair touch-none"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={stop}
          onPointerCancel={stop}
          onLostPointerCapture={stop}
        />
      </div>

      <Segmented label="Ink colour" options={INK_OPTIONS} value={color} onChange={setColor} />

      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          icon="undo"
          disabled={empty}
          onClick={() => setStrokes((prev) => prev.slice(0, -1))}
        >
          Undo
        </Button>
        <Button variant="secondary" icon="eraser" disabled={empty} onClick={() => setStrokes([])}>
          Clear
        </Button>
        <span className="flex-1" />
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button icon="check" disabled={empty} onClick={() => onDone({ strokes, color })}>
          Use signature
        </Button>
      </div>
    </Card>
  );
}
