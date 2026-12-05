import { layoutSignature, type Placement } from '@everything/pdf/sign/placement';
import {
  INK,
  PEN_WIDTH,
  strokePath,
  type Box,
  type Signature,
} from '@everything/pdf/sign/signature';
import { useRef, type PointerEvent } from 'react';

import type { PageSize } from '../../components/pdf';

/** The selected page: its size in points and, once rendered, its image. */
export type PageImage = PageSize & { url?: string };

type Props = {
  thumb: PageImage | undefined;
  signature: Signature;
  bounds: Box;
  placement: Placement;
  date: string;
  /** Click or drag on the page: the signature's new centre as page fractions. */
  onPlace: (centre: { x: number; y: number }) => void;
  disabled?: boolean;
};

/** Used while the page thumbnail renders, or when it can't: A4 portrait in points. */
const A4 = { width: 595.28, height: 841.89 };

const pct = (v: number, of: number) => `${(v / of) * 100}%`;

/**
 * The selected page with the signature where it will land in the PDF. The layout is the
 * package's `layoutSignature` in page units, drawn with percentages, so it scales with the box.
 */
export function SignaturePreview({
  thumb,
  signature,
  bounds,
  placement,
  date,
  onPlace,
  disabled,
}: Props) {
  const page = thumb ?? A4;
  const layout = layoutSignature(page, bounds.height / bounds.width, placement);
  const ink = INK[signature.color].hex;
  const dragging = useRef(false);

  const place = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    onPlace({
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    });
  };

  return (
    <div className="flex justify-center">
      <div
        className={`relative w-full max-w-sm touch-none overflow-hidden border border-zinc-300 bg-white shadow-sm [container-type:inline-size] dark:border-zinc-700 ${disabled ? '' : 'cursor-move'}`}
        style={{ aspectRatio: `${page.width} / ${page.height}` }}
        onPointerDown={(e) => {
          if (disabled || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          dragging.current = true;
          place(e);
        }}
        onPointerMove={(e) => {
          if (dragging.current) place(e);
        }}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        {thumb?.url ? (
          <img
            src={thumb.url}
            alt=""
            draggable={false}
            className="absolute inset-0 size-full select-none"
          />
        ) : null}
        <svg
          aria-hidden="true"
          className="absolute"
          style={{
            left: pct(layout.sig.x, page.width),
            top: pct(layout.sig.y, page.height),
            width: pct(layout.sig.width, page.width),
            height: pct(layout.sig.height, page.height),
          }}
          viewBox={`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`}
        >
          {signature.strokes.map((s, i) => (
            <path
              key={i}
              d={strokePath(s)}
              stroke={ink}
              strokeWidth={PEN_WIDTH}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ))}
        </svg>
        {layout.date ? (
          <span
            className="absolute -translate-x-1/2 leading-none whitespace-nowrap"
            style={{
              left: pct(layout.date.cx, page.width),
              top: pct(layout.date.baseline - layout.date.size * 0.8, page.height),
              fontSize: `${(layout.date.size / page.width) * 100}cqw`,
              fontFamily: 'Helvetica, Arial, sans-serif',
              color: ink,
            }}
          >
            {date}
          </span>
        ) : null}
      </div>
    </div>
  );
}
