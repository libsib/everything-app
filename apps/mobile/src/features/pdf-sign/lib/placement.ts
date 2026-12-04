/**
 * Where the signature goes on a page, in "visual" space: the page as the reader sees it
 * (after /Rotate), origin top-left, y down. Everything scales linearly with the page, so
 * the same maths drives the thumbnail preview (pixels) and the PDF (points).
 */
import type { Box } from './signature';

export type SignSize = 'small' | 'medium' | 'large';
export type SignSpot = 'bottom-left' | 'bottom-center' | 'bottom-right' | 'custom';

export type Placement = {
  size: SignSize;
  spot: SignSpot;
  /** Centre of the signature block as page fractions, used when `spot` is custom. */
  custom: { x: number; y: number };
  withDate: boolean;
};

export type Layout = {
  sig: Box;
  /** Date line centred under the signature; `baseline` is measured from the top. */
  date: { cx: number; baseline: number; size: number } | null;
  /** Centre of the whole block as page fractions (the start point for nudging). */
  centre: { x: number; y: number };
};

export const SIZE_OPTIONS = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
] as const;

export const SPOT_OPTIONS = [
  { value: 'bottom-left', label: 'Bottom', hint: 'left' },
  { value: 'bottom-center', label: 'Bottom', hint: 'center' },
  { value: 'bottom-right', label: 'Bottom', hint: 'right' },
  { value: 'custom', label: 'Custom', hint: 'nudge' },
] as const;

/** One nudge, as a fraction of the page. */
export const NUDGE_STEP = 0.02;

/** Signature width as a fraction of the page's short side. */
const WIDTH: Record<SignSize, number> = { small: 0.22, medium: 0.32, large: 0.45 };
const MAX_HEIGHT = 0.22;
const MARGIN = 0.06;
const DATE_SIZE = 0.022;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/**
 * Lays out a signature of the given aspect (height / width) on a page whose visual size
 * is `page` (any unit).
 */
export function layoutSignature(
  page: { width: number; height: number },
  aspect: number,
  p: Placement,
): Layout {
  const { width: W, height: H } = page;
  const short = Math.min(W, H);
  let w = WIDTH[p.size] * short;
  let h = w * aspect;
  if (h > MAX_HEIGHT * short) {
    h = MAX_HEIGHT * short;
    w = h / aspect;
  }
  const dateSize = DATE_SIZE * short;
  const blockH = h + (p.withDate ? dateSize * 1.6 : 0);
  const m = MARGIN * short;

  let cx = W - m - w / 2;
  let cy = H - m - blockH / 2;
  if (p.spot === 'custom') {
    cx = p.custom.x * W;
    cy = p.custom.y * H;
  } else if (p.spot === 'bottom-left') {
    cx = m + w / 2;
  } else if (p.spot === 'bottom-center') {
    cx = W / 2;
  }
  cx = clamp(cx, w / 2, W - w / 2);
  cy = clamp(cy, blockH / 2, H - blockH / 2);

  const sig = { x: cx - w / 2, y: cy - blockH / 2, width: w, height: h };
  return {
    sig,
    date: p.withDate ? { cx, baseline: sig.y + h + dateSize * 1.15, size: dateSize } : null,
    centre: { x: cx / W, y: cy / H },
  };
}
