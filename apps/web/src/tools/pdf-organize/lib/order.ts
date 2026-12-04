/**
 * Edits to the page order (source page per output position), as pure functions. No PDF
 * code here, so the page stays light; the worker builds the PDF from the final order.
 */
import { moveItem } from '../../../lib/files';

export const identityOrder = (count: number) => Array.from({ length: count }, (_, i) => i);

export const movePage = (order: readonly number[], from: number, to: number) =>
  moveItem(order, from, to);

/** Inserts a copy of position `at` right after it. */
export function duplicatePage(order: readonly number[], at: number): number[] {
  const next = [...order];
  if (at >= 0 && at < order.length) next.splice(at + 1, 0, order[at]);
  return next;
}

export const removePage = (order: readonly number[], at: number) =>
  order.filter((_, i) => i !== at);
