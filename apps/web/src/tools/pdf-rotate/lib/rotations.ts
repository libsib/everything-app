/** Pending page rotations, as the Rotate tool edits them (no PDF code, so the page stays light). */
/** Adds `delta` degrees clockwise to page `i` (or to every page when `i` is omitted). */
export function addRotation(
  rotations: Readonly<Record<number, number>>,
  delta: number,
  pageCount: number,
  i?: number,
): Record<number, number> {
  const next = { ...rotations };
  const pages = i === undefined ? Array.from({ length: pageCount }, (_, p) => p) : [i];
  for (const p of pages) {
    const deg = ((((next[p] ?? 0) + delta) % 360) + 360) % 360;
    if (deg === 0) delete next[p];
    else next[p] = deg;
  }
  return next;
}
