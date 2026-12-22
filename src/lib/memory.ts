import { normalize } from './match';
import type { CategoryId, Item, StoreId, Trip, TripItem } from './types';

/**
 * What the household has paid before, and what that says about a price today. Everything here comes
 * from finished trips, so it works with no signal and on the iPhone, where store catalogs can't be read.
 */

const DAY = 86400000;
/** A price older than this says little about today's. */
const FRESH = 120 * DAY;
/** Smaller differences than this are noise: rounding, a slightly heavier pound of tomatoes. */
const NOTABLE = 0.08;

export interface PaidPrice { price: number; store: StoreId; at: number }

export interface Remembered {
  name: string;
  category: CategoryId;
  /** Newest first. */
  paid: PaidPrice[];
}

export interface PriceMemory {
  /** Past prices of the same barcode, or of the same wording when the barcode is new. */
  find(item: { name: string; ean?: string }): Remembered | undefined;
  /** Everything ever bought, by wording. */
  all: Remembered[];
}

/**
 * Whether the price on an item is some other store's: a catalog's, or what it cost there last time.
 * Stores that publish nothing start out with these until someone types what's on the shelf.
 */
export function isBorrowed(item: Pick<Item, 'price' | 'priceStore' | 'typed'>, store: StoreId): boolean {
  return item.price != null && !item.typed && item.priceStore !== undefined && item.priceStore !== store;
}

/** A thing from the cart as it goes into the finished trip. */
export function toTripItem(i: Item, store: StoreId): TripItem {
  return {
    name: i.name, qty: i.qty, price: i.price ?? 0, category: i.category, ean: i.ean, productName: i.productName, addedBy: i.addedBy,
    ...(isBorrowed(i, store) ? { guess: true } : {}),
  };
}

const eanKey = (ean: string) => ean.replace(/^0+/, '');

export function rememberPrices(trips: Trip[]): PriceMemory {
  const byName = new Map<string, Remembered>();
  const byEan = new Map<string, Remembered>();
  const note = (map: Map<string, Remembered>, key: string, name: string, category: CategoryId, paid: PaidPrice) => {
    const known = map.get(key) ?? { name, category, paid: [] };
    // Bought without noting the price: still worth knowing its aisle.
    if (paid.price > 0) known.paid.push(paid);
    map.set(key, known);
  };
  // Newest first, so the latest wording and aisle are the ones kept.
  for (const t of [...trips].sort((a, b) => b.date - a.date)) {
    for (const i of t.items) {
      const paid = { price: i.guess ? 0 : i.price, store: t.store, at: t.date };
      note(byName, normalize(i.name), i.name, i.category, paid);
      if (i.ean) note(byEan, eanKey(i.ean), i.name, i.category, paid);
    }
  }
  return {
    find: (item) => (item.ean ? byEan.get(eanKey(item.ean)) : undefined) ?? byName.get(normalize(item.name)),
    all: [...byName.values()],
  };
}

let latest: { trips: Trip[]; memory: PriceMemory } | null = null;

/** The memory for these trips, worked out again only when they change. */
export function memoryOf(trips: Trip[]): PriceMemory {
  if (latest?.trips !== trips) latest = { trips, memory: rememberPrices(trips) };
  return latest.memory;
}

/** The middle one of the latest prices, so one sale or one expensive day doesn't decide what's usual. */
export function usualPrice(paid: PaidPrice[]): number {
  const latest = paid.slice(0, 5).map((p) => p.price).sort((a, b) => a - b);
  const mid = Math.floor(latest.length / 2);
  return latest.length % 2 ? latest[mid] : (latest[mid - 1] + latest[mid]) / 2;
}

/** The last price at every store that has one recent enough, cheapest first. */
export function pricesByStore(paid: PaidPrice[], now: number): PaidPrice[] {
  const last = new Map<StoreId, PaidPrice>();
  for (const p of paid) if (!last.has(p.store) && now - p.at <= FRESH) last.set(p.store, p);
  return [...last.values()].sort((a, b) => a.price - b.price);
}

export interface Verdict {
  usual: number;
  /** Against the usual price, as a fraction; null when it's about the same. */
  change: number | null;
  /** Another store where the same thing was clearly cheaper not long ago. */
  cheaper: PaidPrice | null;
}

/** Whether the price on an item is out of the ordinary, or null when there is nothing worth saying. */
export function judgePrice(memory: PriceMemory, item: Pick<Item, 'name' | 'ean' | 'price' | 'priceStore' | 'typed'>, shopping: StoreId, now: number): Verdict | null {
  const price = item.price;
  if (!price) return null;
  const known = memory.find(item);
  if (!known?.paid.length) return null;
  const usual = usualPrice(known.paid);
  const pct = price / usual - 1;
  const change = Math.abs(pct) >= NOTABLE && Math.abs(price - usual) >= 1 ? pct : null;
  const here = item.typed ? shopping : item.priceStore ?? shopping;
  const best = pricesByStore(known.paid, now).find((p) => p.store !== here && p.store !== 'other');
  const cheaper = best && best.price <= price * (1 - NOTABLE) && price - best.price >= 2 ? best : null;
  return change === null && !cheaper ? null : { usual, change, cheaper };
}

export interface BasketTotal { store: StoreId; total: number }
export interface OwnComparison {
  /** Cheapest first, all for the same products. */
  totals: BasketTotal[];
  /** How many of the list's products every one of those stores has a price for. */
  compared: number;
  listed: number;
}

/**
 * What the list would cost at each store, going by what was last paid there. Only products with a
 * price at every store compared count, so it's like for like; a store that would leave too few of
 * them is left out instead.
 */
export function compareFromMemory(memory: PriceMemory, items: Pick<Item, 'name' | 'ean' | 'qty'>[], now: number): OwnComparison | null {
  const lines = items.map((i) => ({ qty: i.qty, at: new Map(pricesByStore(memory.find(i)?.paid ?? [], now).map((p) => [p.store, p.price])) }));
  const reach = new Map<StoreId, number>();
  for (const l of lines) for (const s of l.at.keys()) if (s !== 'other') reach.set(s, (reach.get(s) ?? 0) + 1);
  const stores = [...reach.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s);
  const shared = (set: StoreId[]) => lines.filter((l) => set.every((s) => l.at.has(s)));

  let chosen = stores.slice(0, 2);
  if (chosen.length < 2 || shared(chosen).length < 3) return null;
  for (const s of stores.slice(2)) {
    const next = shared([...chosen, s]).length;
    if (next >= 3 && next >= shared(chosen).length * 0.6) chosen = [...chosen, s];
  }
  const same = shared(chosen);
  const totals = chosen
    .map((store) => ({ store, total: same.reduce((sum, l) => sum + l.at.get(store)! * l.qty, 0) }))
    .sort((a, b) => a.total - b.total);
  return { totals, compared: same.length, listed: items.length };
}

export interface StoreLevel {
  store: StoreId;
  /** How far its prices are from the average of all stores for the same products: -0.04 is 4% cheaper. */
  level: number;
  products: number;
}

/** Which store is cheaper for what this household buys, product by product, weighted by what's spent on it. */
export function storeLevels(memory: PriceMemory, now: number): StoreLevel[] {
  const sums = new Map<StoreId, { off: number; weight: number; products: number }>();
  for (const { paid } of memory.all) {
    const recent = paid.filter((p) => now - p.at <= FRESH * 1.5 && p.store !== 'other');
    const at = new Map<StoreId, number[]>();
    for (const p of recent) at.set(p.store, [...(at.get(p.store) ?? []), p.price]);
    if (at.size < 2) continue;
    const averages = [...at.entries()].map(([store, prices]) => ({ store, price: prices.reduce((s, p) => s + p, 0) / prices.length }));
    const middle = averages.reduce((s, a) => s + a.price, 0) / averages.length;
    const weight = recent.reduce((s, p) => s + p.price, 0);
    for (const a of averages) {
      const e = sums.get(a.store) ?? { off: 0, weight: 0, products: 0 };
      e.off += (a.price / middle - 1) * weight;
      e.weight += weight;
      e.products++;
      sums.set(a.store, e);
    }
  }
  return [...sums.entries()]
    .filter(([, e]) => e.products >= 3)
    .map(([store, e]) => ({ store, level: e.off / e.weight, products: e.products }))
    .sort((a, b) => a.level - b.level);
}

/** The things bought most often, with the last price at every store: the household's own price list. */
export function priceBook(memory: PriceMemory, now: number, limit: number): { name: string; category: CategoryId; times: number; stores: PaidPrice[] }[] {
  return memory.all
    .filter((r) => r.paid.length >= 2)
    .map((r) => ({ name: r.name, category: r.category, times: r.paid.length, stores: pricesByStore(r.paid, now) }))
    .filter((r) => r.stores.length > 0)
    .sort((a, b) => b.times - a.times)
    .slice(0, limit);
}

export interface Recap {
  /** Against the average of the latest trips to the same store; null when it's the first ones. */
  versusUsual: number | null;
  up: { name: string; pct: number; price: number }[];
  down: { name: string; pct: number; price: number }[];
}

/** What there is to say about a trip once it's paid, looking only at the trips before it. */
export function recapTrip(trip: Trip, trips: Trip[]): Recap {
  const earlier = trips.filter((t) => t.id !== trip.id && t.date <= trip.date);
  const same = earlier.filter((t) => t.store === trip.store).sort((a, b) => b.date - a.date).slice(0, 6);
  const memory = rememberPrices(earlier);
  const moved = trip.items
    .filter((i) => !i.guess)
    .map((i) => ({ name: i.name, price: i.price, pct: judgePrice(memory, i, trip.store, trip.date)?.change ?? 0 }))
    .filter((i) => i.pct !== 0);
  return {
    versusUsual: same.length >= 2 ? trip.total - same.reduce((s, t) => s + t.total, 0) / same.length : null,
    up: moved.filter((i) => i.pct > 0).sort((a, b) => b.pct - a.pct),
    down: moved.filter((i) => i.pct < 0).sort((a, b) => a.pct - b.pct),
  };
}
