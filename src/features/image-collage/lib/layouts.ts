/** A cell in normalized canvas space: x, y, w, h all in 0..1. */
export type Cell = { x: number; y: number; w: number; h: number };

export type Layout = { id: string; label: string; cells: readonly Cell[] };

/** Absolute rectangle in canvas units (px or dp). */
export type Rect = { left: number; top: number; width: number; height: number };

export const MIN_PHOTOS = 2;
export const MAX_PHOTOS = 9;

const FULL: Cell = { x: 0, y: 0, w: 1, h: 1 };

/** Equal-height rows top to bottom; row i holds `counts[i]` equal cells. */
function rows(counts: readonly number[], area: Cell = FULL): Cell[] {
  const h = area.h / counts.length;
  return counts.flatMap((n, r) =>
    Array.from({ length: n }, (_, c) => ({
      x: area.x + (c * area.w) / n,
      y: area.y + r * h,
      w: area.w / n,
      h,
    })),
  );
}

/** Equal-width columns left to right; column i holds `counts[i]` equal cells. */
function cols(counts: readonly number[], area: Cell = FULL): Cell[] {
  const w = area.w / counts.length;
  return counts.flatMap((n, c) =>
    Array.from({ length: n }, (_, r) => ({
      x: area.x + c * w,
      y: area.y + (r * area.h) / n,
      w,
      h: area.h / n,
    })),
  );
}

/** One big photo on the left half, the rest as `restCols` on the right half. */
function bigLeft(restCols: readonly number[]): Cell[] {
  return [{ x: 0, y: 0, w: 0.5, h: 1 }, ...cols(restCols, { x: 0.5, y: 0, w: 0.5, h: 1 })];
}

/** One big photo across the top 2/3, the rest as `restRows` underneath. */
function bigTop(restRows: readonly number[]): Cell[] {
  const split = 2 / 3;
  return [
    { x: 0, y: 0, w: 1, h: split },
    ...rows(restRows, { x: 0, y: split, w: 1, h: 1 - split }),
  ];
}

/** 3×3 grid with a 2×2 feature photo in the top-left and five small ones around it. */
const FEATURE_6: Cell[] = [
  { x: 0, y: 0, w: 2 / 3, h: 2 / 3 },
  ...rows([1, 1], { x: 2 / 3, y: 0, w: 1 / 3, h: 2 / 3 }),
  ...rows([3], { x: 0, y: 2 / 3, w: 1, h: 1 / 3 }),
];

const LAYOUTS: Record<number, readonly Layout[]> = {
  2: [
    { id: '2-side', label: 'Side by side', cells: rows([2]) },
    { id: '2-stack', label: 'Stacked', cells: rows([1, 1]) },
  ],
  3: [
    { id: '3-big-left', label: '1 + 2', cells: bigLeft([2]) },
    { id: '3-big-top', label: 'Top + 2', cells: bigTop([2]) },
    { id: '3-row', label: 'Row', cells: rows([3]) },
    { id: '3-column', label: 'Column', cells: rows([1, 1, 1]) },
  ],
  4: [
    { id: '4-grid', label: '2×2', cells: rows([2, 2]) },
    { id: '4-big-left', label: '1 + 3', cells: bigLeft([3]) },
    { id: '4-big-top', label: 'Top + 3', cells: bigTop([3]) },
    { id: '4-row', label: 'Row', cells: rows([4]) },
  ],
  5: [
    { id: '5-2-3', label: '2 + 3', cells: rows([2, 3]) },
    { id: '5-3-2', label: '3 + 2', cells: rows([3, 2]) },
    { id: '5-big-left', label: '1 + 4', cells: bigLeft([2, 2]) },
    { id: '5-cols', label: 'Columns', cells: cols([2, 3]) },
  ],
  6: [
    { id: '6-3x2', label: '3×2', cells: rows([3, 3]) },
    { id: '6-2x3', label: '2×3', cells: rows([2, 2, 2]) },
    { id: '6-feature', label: 'Feature', cells: FEATURE_6 },
    { id: '6-big-top', label: 'Top + 5', cells: bigTop([2, 3]) },
  ],
  7: [
    { id: '7-2-3-2', label: '2 + 3 + 2', cells: rows([2, 3, 2]) },
    { id: '7-3-4', label: '3 + 4', cells: rows([3, 4]) },
    { id: '7-big-top', label: 'Top + 6', cells: bigTop([3, 3]) },
  ],
  8: [
    { id: '8-3-2-3', label: '3 + 2 + 3', cells: rows([3, 2, 3]) },
    { id: '8-4x2', label: '4×2', cells: rows([4, 4]) },
    { id: '8-2x4', label: '2×4', cells: rows([2, 2, 2, 2]) },
  ],
  9: [
    { id: '9-grid', label: '3×3', cells: rows([3, 3, 3]) },
    { id: '9-4-1-4', label: '4 + 1 + 4', cells: rows([4, 1, 4]) },
  ],
};

/** Layouts available for `count` photos (empty outside MIN_PHOTOS..MAX_PHOTOS). */
export function layoutsFor(count: number): readonly Layout[] {
  return LAYOUTS[count] ?? [];
}

export type AspectId = '1:1' | '4:5' | '9:16' | '16:9';

/** Width / height for each canvas aspect. */
export const ASPECTS: Record<AspectId, number> = {
  '1:1': 1,
  '4:5': 4 / 5,
  '9:16': 9 / 16,
  '16:9': 16 / 9,
};

export const ASPECT_OPTIONS: readonly { value: AspectId; label: string }[] = (
  Object.keys(ASPECTS) as AspectId[]
).map((value) => ({ value, label: value }));

/** Long edge of the exported image in pixels. */
export const EXPORT_LONG_EDGE = 2160;

/** Pixel size of the exported collage for an aspect. */
export function exportSize(aspect: AspectId): { width: number; height: number } {
  const r = ASPECTS[aspect];
  return r >= 1
    ? { width: EXPORT_LONG_EDGE, height: Math.round(EXPORT_LONG_EDGE / r) }
    : { width: Math.round(EXPORT_LONG_EDGE * r), height: EXPORT_LONG_EDGE };
}

/** Largest canvas of `aspect` that fits inside maxWidth × maxHeight. */
export function fitCanvas(
  aspect: AspectId,
  maxWidth: number,
  maxHeight: number,
): { width: number; height: number } {
  const r = ASPECTS[aspect];
  const width = Math.max(0, Math.min(maxWidth, maxHeight * r));
  return { width, height: width / r };
}

/**
 * Spacing and corner radius are picked in "design units" for a canvas whose short edge is
 * this long, so the on-screen preview and the high-res export look the same.
 */
export const DESIGN_SHORT_EDGE = 360;

/** Multiplier from design units to canvas units for a canvas of this size. */
export function designScale(width: number, height: number): number {
  return Math.min(width, height) / DESIGN_SHORT_EDGE;
}

/**
 * Places a normalized cell on a width × height canvas with `gap` between cells and around
 * the edge. The canvas is inset by gap/2 and each cell by another gap/2, so the outer
 * margin and the gutters between cells are both exactly `gap`.
 */
export function cellRect(cell: Cell, width: number, height: number, gap: number): Rect {
  const g = Math.max(0, Math.min(gap, width / 2, height / 2));
  const innerW = width - g;
  const innerH = height - g;
  return {
    left: g + cell.x * innerW,
    top: g + cell.y * innerH,
    width: Math.max(0, cell.w * innerW - g),
    height: Math.max(0, cell.h * innerH - g),
  };
}

/**
 * Size a `srcW × srcH` image must be scaled to so it covers a `boxW × boxH` cell
 * (center-crop, "cover"). Null if the source size is unknown.
 */
export function coverSize(
  srcW: number,
  srcH: number,
  boxW: number,
  boxH: number,
): { width: number; height: number } | null {
  if (srcW <= 0 || srcH <= 0) return null;
  const scale = Math.max(boxW / srcW, boxH / srcH);
  return { width: srcW * scale, height: srcH * scale };
}

export const SPACING_OPTIONS = [
  { value: '0', label: 'None' },
  { value: '4', label: '4' },
  { value: '8', label: '8' },
  { value: '16', label: '16' },
  { value: '24', label: '24' },
] as const;

export const RADIUS_OPTIONS = [
  { value: '0', label: 'None' },
  { value: '8', label: '8' },
  { value: '16', label: '16' },
  { value: '24', label: '24' },
  { value: '32', label: '32' },
] as const;

export type SpacingOption = (typeof SPACING_OPTIONS)[number]['value'];
export type RadiusOption = (typeof RADIUS_OPTIONS)[number]['value'];

export const BACKGROUNDS = [
  { value: '#FFFFFF', label: 'White' },
  { value: '#000000', label: 'Black' },
  { value: '#F4EDE4', label: 'Cream' },
  { value: '#F7DDE2', label: 'Blush' },
  { value: '#DCE9D8', label: 'Sage' },
  { value: '#DBE7F5', label: 'Sky' },
] as const;

/** Returns a copy of `list` with items `a` and `b` swapped. */
export function swap<T>(list: readonly T[], a: number, b: number): T[] {
  const next = [...list];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}
