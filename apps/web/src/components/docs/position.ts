/** Reading position inside a scroll container, as the index of the first block on screen. */

/** The `data-block` index at the top of `container`, or null if none is there. */
export function topBlock(container: HTMLElement): number | null {
  const box = container.getBoundingClientRect();
  // Probe a few points near the top, in case the first one falls between blocks.
  for (const dy of [4, 16, 40, 80]) {
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + dy);
    const el = hit?.closest<HTMLElement>('[data-block]');
    if (el && container.contains(el)) return Number(el.dataset.block);
  }
  return null;
}

/** Scrolls `container` so block `index` is at its top. */
export function scrollToBlock(container: HTMLElement, index: number): void {
  const el = container.querySelector<HTMLElement>(`[data-block="${index}"]`);
  if (!el) return;
  container.scrollTop += el.getBoundingClientRect().top - container.getBoundingClientRect().top - 8;
}
