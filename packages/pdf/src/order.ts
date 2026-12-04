/** Page-order checks without pdf-lib, so UIs can import them cheaply. */
import { PdfError } from './core/errors';

/** True when `order` differs from the untouched 0..pageCount-1 sequence. */
export function isReordered(order: readonly number[], pageCount: number): boolean {
  return order.length !== pageCount || order.some((src, i) => src !== i);
}

/** Throws if `order` would produce an empty PDF. */
export function assertKeepsPages(order: readonly number[]): void {
  if (order.length === 0) {
    throw new PdfError('Keep at least one page.');
  }
}
