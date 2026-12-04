import { CATEGORIES, type UnitCategoryId } from '@everything/calc/units';

/** In-memory picks for this app session (not persisted). */
type Pair = { from: string; to: string };

let lastCategory: UnitCategoryId = CATEGORIES[0].id;
const pairs = new Map<UnitCategoryId, Pair>();

export function getLastCategory(): UnitCategoryId {
  return lastCategory;
}

export function setLastCategory(id: UnitCategoryId): void {
  lastCategory = id;
}

export function getPair(id: UnitCategoryId): Pair {
  const saved = pairs.get(id);
  if (saved) return saved;
  const category = CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0];
  return { from: category.defaultFrom, to: category.defaultTo };
}

export function setPair(id: UnitCategoryId, pair: Pair): void {
  pairs.set(id, pair);
}
