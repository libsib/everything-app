import { CATEGORIES, getCategory, type UnitCategoryId } from '@everything/calc/units';

/** Picks for this visit: kept while you move around the site, not saved. */
export type Pair = { from: string; to: string };

let lastCategory: UnitCategoryId = CATEGORIES[0].id;
const pairs = new Map<UnitCategoryId, Pair>();

export function getLastCategory(): UnitCategoryId {
  return lastCategory;
}

export function setLastCategory(id: UnitCategoryId): void {
  lastCategory = id;
}

export function getPair(id: UnitCategoryId): Pair {
  const category = getCategory(id);
  return pairs.get(id) ?? { from: category.defaultFrom, to: category.defaultTo };
}

export function setPair(id: UnitCategoryId, pair: Pair): void {
  pairs.set(id, pair);
}
