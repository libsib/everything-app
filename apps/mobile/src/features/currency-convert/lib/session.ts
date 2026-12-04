import { DEFAULT_FROM, DEFAULT_TO } from '@everything/calc/currency';

/** In-memory picks for this app session (not persisted). */
export type Pair = { from: string; to: string };

let pair: Pair = { from: DEFAULT_FROM, to: DEFAULT_TO };

export function getPair(): Pair {
  return pair;
}

export function setPair(next: Pair): void {
  pair = next;
}
