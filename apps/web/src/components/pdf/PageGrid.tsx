import { useState, type DragEvent } from 'react';

import { Icon } from '../Icon';
import { PageThumb } from './PageThumb';
import type { PdfPreviewDoc } from './pdfjs';

type Props = {
  /** The open document, or null while it opens / if it can't render (blank pages). */
  doc: PdfPreviewDoc | null;
  /** Number of tiles. */
  count: number;
  /** Source page (0-based) shown in tile `i`. Defaults to `i` (organize maps it). */
  pageAt?: (i: number) => number;
  /** Tile `i` is highlighted (selected / picked). */
  isSelected?: (i: number) => boolean;
  /** Clicking a tile. Omit for a read-only grid. */
  onActivate?: (i: number) => void;
  /** Extra rotation (degrees clockwise) to draw tile `i` with. */
  rotationAt?: (i: number) => number;
  /** Short badge in the corner, e.g. "+90°" or "p.3". */
  badgeAt?: (i: number) => string | undefined;
  /** Accessible name of tile `i`. Defaults to "Page n". */
  labelAt?: (i: number) => string;
  /** Drag a tile onto another to move it there (mouse; keyboard users get buttons). */
  onMove?: (from: number, to: number) => void;
  disabled?: boolean;
};

/**
 * Pages of a PDF as a grid of lazily rendered thumbnails. Each tile is a button
 * (`aria-pressed` when selectable), so it works with the keyboard and screen readers.
 */
export function PageGrid({
  doc,
  count,
  pageAt = (i) => i,
  isSelected,
  onActivate,
  rotationAt,
  badgeAt,
  labelAt = (i) => `Page ${i + 1}`,
  onMove,
  disabled,
}: Props) {
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  const dragProps = (i: number) =>
    onMove && !disabled
      ? {
          draggable: true,
          onDragStart: (e: DragEvent) => {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', String(i));
            setDragFrom(i);
          },
          onDragOver: (e: DragEvent) => {
            if (dragFrom === null) return;
            e.preventDefault();
            setDragOver(i);
          },
          onDragLeave: () => setDragOver((v) => (v === i ? null : v)),
          onDrop: (e: DragEvent) => {
            e.preventDefault();
            if (dragFrom !== null && dragFrom !== i) onMove(dragFrom, i);
            setDragFrom(null);
            setDragOver(null);
          },
          onDragEnd: () => {
            setDragFrom(null);
            setDragOver(null);
          },
        }
      : {};

  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(9rem,1fr))]">
      {Array.from({ length: count }, (_, i) => {
        const selected = isSelected?.(i) ?? false;
        const badge = badgeAt?.(i);
        return (
          <li key={i} {...dragProps(i)}>
            <button
              type="button"
              disabled={disabled || !onActivate}
              aria-pressed={isSelected ? selected : undefined}
              aria-label={labelAt(i)}
              onClick={() => onActivate?.(i)}
              className={`group relative flex w-full flex-col items-center gap-1.5 rounded-lg border-2 p-2 transition outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-default ${
                selected
                  ? 'border-accent bg-zinc-100 dark:bg-zinc-800'
                  : dragOver === i
                    ? 'border-zinc-400 dark:border-zinc-500 border-dashed'
                    : 'border-transparent enabled:hover:bg-zinc-100 dark:enabled:hover:bg-zinc-800/60'
              } ${dragFrom === i ? 'opacity-40' : ''} ${disabled && onActivate ? 'opacity-60' : ''}`}
            >
              <div className="aspect-[3/4] w-full">
                <PageThumb doc={doc} index={pageAt(i)} rotation={rotationAt?.(i) ?? 0} />
              </div>
              <span className="text-xs font-medium text-zinc-600 tabular-nums dark:text-zinc-400">
                {i + 1}
              </span>
              {badge ? (
                <span className="absolute top-1.5 left-1.5 rounded-md bg-zinc-900/80 px-1.5 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                  {badge}
                </span>
              ) : null}
              {selected ? (
                <span className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-accent text-accent-fg">
                  <Icon name="check" size={16} />
                </span>
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
