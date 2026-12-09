import { normalize } from './match';
import type { CategoryId, Item, StoreId, Trip, TripItem } from './types';

/** Everything on the Spending screen is computed here from the saved trips. Pure functions, no I/O. */

export type Period = 'month' | '3m' | 'year' | 'all';

const DAY = 86400000;

export function startOfMonth(t: number, offset = 0): number {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth() + offset, 1).getTime();
}

export function periodRange(period: Period, now: number): { from: number; to: number; prevFrom: number; prevTo: number } {
  const to = now + 1;
  if (period === 'month') {
    const from = startOfMonth(now);
    // Compare against the same number of days of last month, so a half-finished month isn't
    // judged against a whole one.
    const prevFrom = startOfMonth(now, -1);
    return { from, to, prevFrom, prevTo: Math.min(prevFrom + (now - from), from) };
  }
  if (period === '3m') {
    const from = startOfMonth(now, -2);
    return { from, to, prevFrom: startOfMonth(now, -5), prevTo: from };
  }
  if (period === 'year') {
    const from = new Date(new Date(now).getFullYear(), 0, 1).getTime();
    const prevFrom = new Date(new Date(now).getFullYear() - 1, 0, 1).getTime();
    return { from, to, prevFrom, prevTo: prevFrom + (now - from) };
  }
  return { from: 0, to, prevFrom: 0, prevTo: 0 };
}

export function inRange(trips: Trip[], from: number, to: number): Trip[] {
  return trips.filter((t) => t.date >= from && t.date < to);
}

export function lineTotal(i: TripItem): number {
  return i.price * i.qty;
}

export function itemSum(t: Trip): number {
  return t.items.reduce((s, i) => s + lineTotal(i), 0);
}

/**
 * When a receipt total was typed in, it can differ from the sum of the lines (bags, rounding,
 * something not scanned). Spread the difference so breakdowns still add up to what was paid.
 */
function scale(t: Trip): number {
  const sum = itemSum(t);
  return sum > 0 ? t.total / sum : 1;
}

export interface Summary {
  total: number;
  trips: number;
  avgTrip: number;
  items: number;
  prevTotal: number;
  /** Change against the previous period, as a fraction. null when there is nothing to compare to. */
  delta: number | null;
}

export function summarize(trips: Trip[], period: Period, now: number): Summary {
  const r = periodRange(period, now);
  const cur = inRange(trips, r.from, r.to);
  const total = cur.reduce((s, t) => s + t.total, 0);
  const prevTotal = period === 'all' ? 0 : inRange(trips, r.prevFrom, r.prevTo).reduce((s, t) => s + t.total, 0);
  return {
    total,
    trips: cur.length,
    avgTrip: cur.length ? total / cur.length : 0,
    items: cur.reduce((s, t) => s + t.items.reduce((n, i) => n + i.qty, 0), 0),
    prevTotal,
    delta: prevTotal > 0 ? (total - prevTotal) / prevTotal : null,
  };
}

export function byMonth(trips: Trip[], months: number, now: number): { key: string; start: number; total: number; trips: number }[] {
  const out = [];
  for (let i = months - 1; i >= 0; i--) {
    const start = startOfMonth(now, -i);
    const inMonth = inRange(trips, start, startOfMonth(now, -i + 1));
    const d = new Date(start);
    out.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      start,
      total: inMonth.reduce((s, t) => s + t.total, 0),
      trips: inMonth.length,
    });
  }
  return out;
}

export function byCategory(trips: Trip[]): { id: CategoryId; total: number; share: number }[] {
  const sums = new Map<CategoryId, number>();
  let all = 0;
  for (const t of trips) {
    const k = scale(t);
    for (const i of t.items) {
      const v = lineTotal(i) * k;
      sums.set(i.category, (sums.get(i.category) ?? 0) + v);
      all += v;
    }
  }
  return [...sums.entries()]
    .filter(([, total]) => total > 0)
    .map(([id, total]) => ({ id, total, share: all ? total / all : 0 }))
    .sort((a, b) => b.total - a.total);
}

export function byStore(trips: Trip[]): { store: StoreId; total: number; trips: number; share: number }[] {
  const sums = new Map<StoreId, { total: number; trips: number }>();
  let all = 0;
  for (const t of trips) {
    const s = sums.get(t.store) ?? { total: 0, trips: 0 };
    s.total += t.total;
    s.trips++;
    all += t.total;
    sums.set(t.store, s);
  }
  return [...sums.entries()]
    .map(([store, v]) => ({ store, ...v, share: all ? v.total / all : 0 }))
    .sort((a, b) => b.total - a.total);
}

/** The same thing bought twice should count once, whether it was typed "Huevos" or "huevos ". */
function productKey(i: TripItem): string {
  return i.ean ? `ean:${i.ean.replace(/^0+/, '')}` : `name:${normalize(i.name)}`;
}

export interface ProductStat {
  key: string;
  name: string;
  total: number;
  qty: number;
  times: number;
  avgPrice: number;
}

export function topProducts(trips: Trip[], limit: number): ProductStat[] {
  const map = new Map<string, ProductStat>();
  for (const t of trips) {
    const k = scale(t);
    const seen = new Set<string>();
    for (const i of t.items) {
      const key = productKey(i);
      const p = map.get(key) ?? { key, name: i.name, total: 0, qty: 0, times: 0, avgPrice: 0 };
      p.total += lineTotal(i) * k;
      p.qty += i.qty;
      if (!seen.has(key)) { p.times++; seen.add(key); }
      map.set(key, p);
    }
  }
  return [...map.values()]
    .map((p) => ({ ...p, avgPrice: p.qty ? p.total / p.qty : 0 }))
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);
}

export interface PriceChange {
  key: string;
  name: string;
  first: number;
  last: number;
  /** Fractional change from the first to the latest price paid. */
  pct: number;
  firstAt: number;
  lastAt: number;
  points: { at: number; price: number; store: StoreId }[];
}

/** How the price you pay for the things you buy again has moved: your own inflation. */
export function priceChanges(trips: Trip[]): PriceChange[] {
  const map = new Map<string, { name: string; points: { at: number; price: number; store: StoreId }[] }>();
  for (const t of [...trips].sort((a, b) => a.date - b.date)) {
    for (const i of t.items) {
      if (!(i.price > 0)) continue;
      const key = productKey(i);
      const e = map.get(key) ?? { name: i.name, points: [] };
      e.points.push({ at: t.date, price: i.price, store: t.store });
      map.set(key, e);
    }
  }
  const out: PriceChange[] = [];
  for (const [key, e] of map) {
    if (e.points.length < 2) continue;
    const first = e.points[0];
    const last = e.points[e.points.length - 1];
    if (last.at - first.at < DAY) continue;
    out.push({ key, name: e.name, first: first.price, last: last.price, pct: (last.price - first.price) / first.price, firstAt: first.at, lastAt: last.at, points: e.points });
  }
  return out.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
}

/** Average change across everything bought more than once, weighted by what was spent on it. */
export function personalInflation(changes: PriceChange[]): number | null {
  let weight = 0;
  let sum = 0;
  for (const c of changes) {
    const w = c.points.reduce((s, p) => s + p.price, 0);
    weight += w;
    sum += c.pct * w;
  }
  return weight ? sum / weight : null;
}

export interface Usual {
  name: string;
  category: CategoryId;
  ean?: string;
  lastPrice: number;
  times: number;
  everyDays: number;
  daysSince: number;
}

/**
 * Things bought on a rhythm that are due again and aren't on the list yet.
 * "Due" means at least 80% of the usual gap has gone by since the last purchase.
 */
export function usualsDue(trips: Trip[], items: Item[], now: number): Usual[] {
  const onList = new Set(items.map((i) => normalize(i.name)));
  const map = new Map<string, { item: TripItem; dates: number[] }>();
  for (const t of [...trips].sort((a, b) => a.date - b.date)) {
    for (const i of t.items) {
      const key = normalize(i.name);
      const e = map.get(key) ?? { item: i, dates: [] };
      if (!e.dates.length || t.date - e.dates[e.dates.length - 1] > DAY / 2) e.dates.push(t.date);
      e.item = i;
      map.set(key, e);
    }
  }
  const out: Usual[] = [];
  for (const [key, e] of map) {
    if (e.dates.length < 2 || onList.has(key)) continue;
    const span = e.dates[e.dates.length - 1] - e.dates[0];
    const everyDays = span / (e.dates.length - 1) / DAY;
    const daysSince = (now - e.dates[e.dates.length - 1]) / DAY;
    if (everyDays < 1 || daysSince < everyDays * 0.8 || daysSince > everyDays * 4 + 30) continue;
    out.push({ name: e.item.name, category: e.item.category, ean: e.item.ean, lastPrice: e.item.price, times: e.dates.length, everyDays, daysSince });
  }
  return out.sort((a, b) => b.daysSince / b.everyDays - a.daysSince / a.everyDays).slice(0, 8);
}

/** Names typed before, most frequent first, for autocomplete. */
export function knownNames(trips: Trip[]): { name: string; category: CategoryId; price: number; times: number }[] {
  const map = new Map<string, { name: string; category: CategoryId; price: number; times: number }>();
  for (const t of [...trips].sort((a, b) => a.date - b.date)) {
    for (const i of t.items) {
      const key = normalize(i.name);
      const e = map.get(key) ?? { name: i.name, category: i.category, price: i.price, times: 0 };
      e.times++;
      e.price = i.price;
      map.set(key, e);
    }
  }
  return [...map.values()].sort((a, b) => b.times - a.times);
}

export function byPerson(trips: Trip[]): { name: string; items: number; share: number }[] {
  const map = new Map<string, number>();
  let all = 0;
  for (const t of trips) for (const i of t.items) {
    if (!i.addedBy) continue;
    map.set(i.addedBy, (map.get(i.addedBy) ?? 0) + 1);
    all++;
  }
  return [...map.entries()].map(([name, items]) => ({ name, items, share: items / all })).sort((a, b) => b.items - a.items);
}

export interface BudgetStatus {
  budget: number;
  spent: number;
  left: number;
  /** Where the month is heading if spending keeps this pace. */
  projected: number;
  /** Fraction of the month gone by. */
  monthProgress: number;
  level: 'good' | 'warning' | 'critical';
}

export function budgetStatus(trips: Trip[], budget: number, now: number): BudgetStatus {
  const from = startOfMonth(now);
  const end = startOfMonth(now, 1);
  const spent = inRange(trips, from, end).reduce((s, t) => s + t.total, 0);
  const monthProgress = Math.min(1, Math.max((now - from) / (end - from), 1 / 31));
  const projected = spent / monthProgress;
  const level = spent > budget ? 'critical' : projected > budget * 1.05 ? 'warning' : 'good';
  return { budget, spent, left: budget - spent, projected, monthProgress, level };
}

export function busiestWeekday(trips: Trip[]): number | null {
  if (trips.length < 3) return null;
  const counts = new Array(7).fill(0);
  for (const t of trips) counts[new Date(t.date).getDay()]++;
  return counts.indexOf(Math.max(...counts));
}
