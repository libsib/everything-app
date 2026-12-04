import { DEFAULT_FROM, DEFAULT_TO } from '@everything/calc/currency';

/** Picks for this visit: kept while you move around the site, not saved. */
export type Pair = { from: string; to: string };

let pair: Pair = { from: DEFAULT_FROM, to: DEFAULT_TO };

export function getPair(): Pair {
  return pair;
}

export function setPair(next: Pair): void {
  pair = next;
}
