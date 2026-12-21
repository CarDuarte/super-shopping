import { CATEGORIES } from './catalog';
import type { CategoryId, Item, StoreId, Trip } from './types';

/**
 * The order this household walks through a store, learned from the order things were checked off
 * there. Nobody has to sort any aisles: shopping is what teaches it.
 */

/** One visit proves little: it can start at the back because that's where the milk is. */
const ENOUGH = 2;
/** Only the latest trips count, so a store that moves its shelves is learned again. */
const LATEST = 8;
/** Checking everything off within a couple of minutes means it was done at the till, not along the way. */
const MIN_SPAN = 3 * 60000;
/** How much the usual order still says about two aisles once trips have an opinion. */
const HUNCH = 0.4;

function median(sorted: number[]): number {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** The aisles of a finished cart in the order they were walked, or undefined when the checks don't tell. */
export function routeOf(cart: Item[]): CategoryId[] | undefined {
  const times = new Map<CategoryId, number[]>();
  for (const i of [...cart].sort((a, b) => (a.checkedAt ?? 0) - (b.checkedAt ?? 0))) {
    // "Otros" isn't a place in the store.
    if (i.checkedAt && i.category !== 'other') times.set(i.category, [...(times.get(i.category) ?? []), i.checkedAt]);
  }
  const all = [...times.values()].flat();
  if (times.size < 3 || Math.max(...all) - Math.min(...all) < MIN_SPAN) return undefined;
  // The middle check of an aisle says when it was walked, even if one thing was forgotten and fetched later.
  return [...times.entries()].sort((a, b) => median(a[1]) - median(b[1])).map(([id]) => id);
}

export interface AisleOrder {
  order: CategoryId[];
  /** How many trips the order was learned from. 0 while there aren't enough. */
  learnedFrom: number;
}

/** The aisles of a store in walking order. Ones never visited there go next to their usual neighbour. */
export function aisleOrder(trips: Trip[], store: StoreId): AisleOrder {
  const usual = CATEGORIES.map((c) => c.id);
  const routes = trips
    .filter((t) => t.store === store && t.route && t.route.length > 1)
    .sort((a, b) => b.date - a.date)
    .slice(0, LATEST)
    .map((t) => t.route!);
  if (routes.length < ENOUGH) return { order: usual, learnedFrom: 0 };

  // Every trip votes on every pair of aisles it passed: which one came first?
  const before = (a: CategoryId, b: CategoryId): number => {
    let yes = usual.indexOf(a) < usual.indexOf(b) ? HUNCH : 0;
    let votes = HUNCH;
    routes.forEach((route, age) => {
      const ia = route.indexOf(a), ib = route.indexOf(b);
      if (ia < 0 || ib < 0) return;
      const weight = 0.85 ** age;
      votes += weight;
      if (ia < ib) yes += weight;
    });
    return yes / votes;
  };
  const visited = usual.filter((id) => id !== 'other' && routes.some((r) => r.includes(id)));
  const score = new Map(visited.map((a) => [a, visited.reduce((s, b) => (a === b ? s : s + before(a, b)), 0)]));
  const order = [...visited].sort((a, b) => score.get(b)! - score.get(a)!);
  for (const [i, id] of usual.entries()) {
    if (id !== 'other' && !visited.includes(id)) order.splice(i === 0 ? 0 : order.indexOf(usual[i - 1]) + 1, 0, id);
  }
  return { order: [...order, 'other'], learnedFrom: routes.length };
}
