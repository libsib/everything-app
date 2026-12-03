/** A hand-drawn signature: strokes of points in signature-pad pixels (origin top-left). */
export type Point = { x: number; y: number };
export type Stroke = Point[];
export type InkColor = 'black' | 'blue';
export type Signature = { strokes: Stroke[]; color: InkColor };
export type Box = { x: number; y: number; width: number; height: number };

/** Pen width in pad pixels; scaled along with the signature when placed. */
export const PEN_WIDTH = 3;

export const INK: Record<InkColor, { hex: string; rgb: [number, number, number] }> = {
  black: { hex: '#111111', rgb: [0.067, 0.067, 0.067] },
  blue: { hex: '#1D3FBF', rgb: [0.114, 0.247, 0.749] },
};

export const INK_OPTIONS = [
  { value: 'black', label: 'Black' },
  { value: 'blue', label: 'Blue' },
] as const;

/** Bounding box of all strokes, padded by half the pen so round ends aren't clipped. */
export function signatureBounds(strokes: readonly Stroke[]): Box | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const stroke of strokes) {
    for (const p of stroke) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
  }
  if (minX === Infinity) return null;
  const pad = PEN_WIDTH / 2;
  return {
    x: minX - pad,
    y: minY - pad,
    width: maxX - minX + PEN_WIDTH,
    height: maxY - minY + PEN_WIDTH,
  };
}

const num = (n: number) => String(Math.round(n * 100) / 100);

/**
 * Smooth SVG path for one stroke: quadratic curves through the midpoints of consecutive
 * points. `map` transforms each point first (e.g. into PDF coordinates).
 */
export function strokePath(stroke: Stroke, map: (p: Point) => Point = (p) => p): string {
  const pts = stroke.map(map);
  const first = pts[0];
  if (!first) return '';
  const at = (p: Point) => `${num(p.x)} ${num(p.y)}`;
  // A single tap becomes a tiny segment so the round cap draws a dot.
  if (pts.length === 1) return `M${at(first)} L${at({ x: first.x + 0.01, y: first.y })}`;
  let d = `M${at(first)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const next = pts[i + 1];
    d += ` Q${at(p)} ${at({ x: (p.x + next.x) / 2, y: (p.y + next.y) / 2 })}`;
  }
  return `${d} L${at(pts[pts.length - 1])}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "3 Dec 2026": unambiguous and drawable with the standard PDF fonts. */
export function formatSignDate(date: Date): string {
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}
