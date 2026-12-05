import {
  HIGHLIGHT,
  isDrag,
  TEXT_COLORS,
  TEXT_LINE_HEIGHT,
  type Annotation,
  type EditTool,
} from '@everything/pdf/edit/annotations';
import {
  hitTest,
  moveRect,
  pointOnPage,
  rectFromDrag,
  type Point,
  type Rect,
} from '@everything/pdf/placement';
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';

import type { PageImage } from '../../components/pdf';

/** Used while the page renders, or when it can't: A4 portrait in points. */
const A4 = { width: 595.28, height: 841.89 };
/** Arrow-key step, as a page fraction (Shift: 5×). */
const KEY_STEP = 0.005;

type Drag =
  | { mode: 'create'; start: Point; current: Point }
  | { mode: 'move'; id: string; orig: Rect; start: Point; current: Point };

type Props = {
  page: PageImage | undefined;
  pageNumber: number;
  /** Annotations on this page, in drawing order. */
  annotations: readonly Annotation[];
  /** Object URLs of the added images, by image id. */
  imageUrls: ReadonlyMap<string, string>;
  tool: EditTool;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** A tap or drag on empty page: where it started and ended (page fractions). */
  onPlace: (start: Point, end: Point) => void;
  onMove: (id: string, rect: Rect) => void;
  onRemove: (id: string) => void;
  onUndo: () => void;
  disabled?: boolean;
};

const pct = (v: number) => `${v * 100}%`;

function boxStyle(r: Rect): CSSProperties {
  return { left: pct(r.x), top: pct(r.y), width: pct(r.width), height: pct(r.height) };
}

/**
 * The page with its edits drawn where they will land in the PDF (page fractions → %). Click
 * or drag on empty page to add with the current tool; drag an edit to move it. Keyboard:
 * Tab here, then arrows move the selected edit, Delete removes it, Ctrl/Cmd+Z undoes.
 */
export function EditCanvas({
  page,
  pageNumber,
  annotations,
  imageUrls,
  tool,
  selectedId,
  onSelect,
  onPlace,
  onMove,
  onRemove,
  onUndo,
  disabled,
}: Props) {
  const size = page ?? A4;
  const [drag, setDrag] = useState<Drag | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const pointer = (e: PointerEvent<HTMLDivElement>) =>
    pointOnPage(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    box.current?.focus();
    const p = pointer(e);
    const hit = hitTest(
      annotations.map((a) => a.rect),
      p,
      0.005,
    );
    if (hit >= 0) {
      const a = annotations[hit];
      onSelect(a.id);
      setDrag({ mode: 'move', id: a.id, orig: a.rect, start: p, current: p });
    } else {
      onSelect(null);
      setDrag({ mode: 'create', start: p, current: p });
    }
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const p = pointer(e);
    setDrag(null);
    if (drag.mode === 'move') {
      if (isDrag(drag.start, p)) {
        onMove(drag.id, moveRect(drag.orig, p.x - drag.start.x, p.y - drag.start.y));
      }
    } else {
      onPlace(drag.start, p);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      onUndo();
      return;
    }
    const selected = annotations.find((a) => a.id === selectedId);
    if (!selected) return;
    const step = e.shiftKey ? KEY_STEP * 5 : KEY_STEP;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[e.key];
    if (move) {
      e.preventDefault();
      onMove(selected.id, moveRect(selected.rect, move[0], move[1]));
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      onRemove(selected.id);
    } else if (e.key === 'Escape') {
      onSelect(null);
    }
  };

  const rectOf = (a: Annotation): Rect =>
    drag?.mode === 'move' && drag.id === a.id
      ? moveRect(drag.orig, drag.current.x - drag.start.x, drag.current.y - drag.start.y)
      : a.rect;

  const draft =
    drag?.mode === 'create' && tool !== 'text' && isDrag(drag.start, drag.current)
      ? rectFromDrag(drag.start, drag.current)
      : null;

  return (
    <div
      ref={box}
      role="application"
      aria-label={`Page ${pageNumber}. Click or drag to add; drag an edit to move it. Arrow keys move the selected edit, Delete removes it.`}
      tabIndex={0}
      onKeyDown={onKeyDown}
      className={`relative w-full touch-none overflow-hidden border border-zinc-300 bg-white select-none [container-type:inline-size] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent dark:border-zinc-700 ${disabled ? '' : tool === 'text' ? 'cursor-text' : 'cursor-crosshair'}`}
      style={{ aspectRatio: `${size.width} / ${size.height}` }}
      onPointerDown={onPointerDown}
      onPointerMove={(e) => {
        if (drag) setDrag({ ...drag, current: pointer(e) });
      }}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setDrag(null)}
    >
      {page?.url ? (
        <img
          src={page.url}
          alt=""
          draggable={false}
          className="pointer-events-none absolute inset-0 size-full"
        />
      ) : null}
      {annotations.map((a) => {
        const r = rectOf(a);
        const selected = a.id === selectedId;
        const ring = selected ? 'outline-2 outline-offset-1 outline-accent' : '';
        switch (a.kind) {
          case 'text':
            return (
              <span
                key={a.id}
                className={`absolute leading-none whitespace-pre ${ring}`}
                style={{
                  left: pct(r.x),
                  top: pct(r.y),
                  minWidth: pct(r.width),
                  fontSize: `${(a.size / size.width) * 100}cqw`,
                  lineHeight: TEXT_LINE_HEIGHT,
                  fontFamily: 'Helvetica, Arial, sans-serif',
                  color: TEXT_COLORS[a.color].hex,
                }}
              >
                {a.text}
              </span>
            );
          case 'image': {
            const url = imageUrls.get(a.imageId);
            return url ? (
              <img
                key={a.id}
                src={url}
                alt=""
                draggable={false}
                className={`absolute ${ring}`}
                style={boxStyle(r)}
              />
            ) : null;
          }
          case 'highlight':
            return (
              <span
                key={a.id}
                className={`absolute ${ring}`}
                style={{
                  ...boxStyle(r),
                  backgroundColor: HIGHLIGHT.hex,
                  opacity: HIGHLIGHT.opacity,
                }}
              />
            );
          case 'whiteout':
            return (
              <span
                key={a.id}
                className={`absolute bg-white outline-1 outline-zinc-400 outline-dashed ${ring}`}
                style={boxStyle(r)}
              />
            );
          case 'redact':
            return <span key={a.id} className={`absolute bg-black ${ring}`} style={boxStyle(r)} />;
        }
      })}
      {draft ? (
        <span
          className="pointer-events-none absolute border border-dashed border-zinc-900"
          style={boxStyle(draft)}
        />
      ) : null}
    </div>
  );
}
