import { describe, expect, it } from 'vitest';
import { categorize, LIVE_STORES, SEARCH_STORES, STORES, storeDef } from '../catalog';
import { knownNames, monthPace, priceChanges, suggestTripBudget, tripRhythm } from '../insights';
import { splitEntries } from '../match';
import { forPeople, isListed, MEALS, mealsFor } from '../meals';
import { compareFromMemory, isBorrowed, judgePrice, priceBook, recapTrip, rememberPrices, storeLevels, toTripItem, usualPrice } from '../memory';
import { aisleOrder, routeOf } from '../route';
import type { CategoryId, Item, StoreId, Trip } from '../types';

const DAY = 86400000;
const MIN = 60000;
const now = new Date(2026, 11, 21, 12).getTime();

function trip(daysAgo: number, store: StoreId, items: [string, number, number?][], extra: Partial<Trip> = {}): Trip {
  const list = items.map(([name, price, qty = 1]) => ({ name, price, qty, category: categorize(name) }));
  return { id: `${daysAgo}-${store}`, date: now - daysAgo * DAY, store, items: list, total: list.reduce((s, i) => s + i.price * i.qty, 0), by: 'x', ...extra };
}

function checked(name: string, category: CategoryId, minute: number): Item {
  return { id: name, name, qty: 1, category, addedBy: 'x', createdAt: 0, checked: true, checkedAt: now + minute * MIN };
}

describe('aisle routes', () => {
  it('reads the walk from when things were checked off', () => {
    const cart = [checked('Leche', 'dairy', 12), checked('Tomates', 'produce', 1), checked('Pollo', 'meat', 6), checked('Papas', 'produce', 2), checked('Cebolla', 'produce', 25)];
    // The onion was fetched at the end, but produce is still where the trip started.
    expect(routeOf(cart)).toEqual(['produce', 'meat', 'dairy']);
  });
  it('learns nothing from checks made all at once, or from too few aisles', () => {
    expect(routeOf([checked('a', 'dairy', 0), checked('b', 'meat', 0.1), checked('c', 'produce', 0.2)])).toBeUndefined();
    expect(routeOf([checked('a', 'dairy', 0), checked('b', 'meat', 10), checked('c', 'other', 20)])).toBeUndefined();
  });
  it('orders the aisles the way the store is walked, once two trips agree', () => {
    const route: CategoryId[] = ['cleaning', 'drinks', 'dairy', 'meat', 'produce'];
    const once = [trip(9, 'walmart', [], { route })];
    expect(aisleOrder(once, 'walmart').learnedFrom).toBe(0);
    const twice = [...once, trip(2, 'walmart', [], { route })];
    const { order, learnedFrom } = aisleOrder(twice, 'walmart');
    expect(learnedFrom).toBe(2);
    expect(order.filter((id) => route.includes(id))).toEqual(route);
    expect(order).toHaveLength(14);
    expect(order[13]).toBe('other');
    // Never bought there, so it waits next to the aisle it usually follows.
    expect(order.indexOf('snacks')).toBe(order.indexOf('drinks') + 1);
    expect(order.indexOf('bakery')).toBe(order.indexOf('dairy') + 1);
    // Another store has its own route.
    expect(aisleOrder(twice, 'paiz').learnedFrom).toBe(0);
  });
  it('follows a store that moved its shelves', () => {
    const old: CategoryId[] = ['produce', 'meat', 'dairy'];
    const moved: CategoryId[] = ['dairy', 'meat', 'produce'];
    const trips = [trip(60, 'colonia', [], { route: old }), trip(50, 'colonia', [], { route: old }), ...[30, 20, 10, 2].map((d) => trip(d, 'colonia', [], { route: moved }))];
    expect(aisleOrder(trips, 'colonia').order.filter((id) => moved.includes(id))).toEqual(moved);
  });
});

describe('price memory', () => {
  const trips = [
    trip(5, 'colonia', [['Leche', 44], ['Arroz', 80], ['Huevos', 140], ['Café', 100]]),
    trip(12, 'walmart', [['Leche', 38], ['Arroz', 76], ['Huevos', 128], ['Pan', 50]]),
    trip(20, 'colonia', [['Leche', 43], ['Arroz', 82], ['Huevos', 138]]),
    trip(200, 'paiz', [['Leche', 30], ['Arroz', 70], ['Huevos', 110]]),
  ];
  const memory = rememberPrices(trips);
  const item = (name: string, price?: number, priceStore?: StoreId) => ({ name, price, priceStore, qty: 1 });

  it('takes the middle of the latest prices as the usual one', () => {
    expect(usualPrice([44, 90, 43, 42, 45].map((price) => ({ price, store: 'colonia' as const, at: 0 })))).toBe(44);
    expect(usualPrice([{ price: 40, store: 'colonia', at: 0 }, { price: 44, store: 'colonia', at: 0 }])).toBe(42);
  });
  it('speaks up only when a price is out of the ordinary', () => {
    expect(judgePrice(memory, item('café', 101), 'colonia', now)).toBeNull();
    expect(judgePrice(memory, item('Café', 125), 'colonia', now)?.change).toBeCloseTo(0.25);
    expect(judgePrice(memory, item('Café', 80), 'colonia', now)?.change).toBeCloseTo(-0.2);
    expect(judgePrice(memory, item('Café'), 'colonia', now)).toBeNull();
    expect(judgePrice(memory, item('Nunca comprado', 10), 'colonia', now)).toBeNull();
  });
  it('points at a store that was clearly cheaper, but not at old prices', () => {
    const v = judgePrice(memory, item('Leche', 44), 'colonia', now)!;
    expect(v.cheaper).toMatchObject({ store: 'walmart', price: 38 });
    // Shopping where it's cheap already, there is nowhere better to send anyone.
    expect(judgePrice(memory, item('Leche', 38, 'walmart'), 'walmart', now)?.cheaper ?? null).toBeNull();
  });
  it('goes by the barcode when there is one', () => {
    const coded = rememberPrices([{ ...trip(3, 'colonia', []), items: [{ name: 'Leche', price: 60, qty: 1, category: 'dairy', ean: '0742100081136' }] }, ...trips]);
    expect(judgePrice(coded, { name: 'Leche', ean: '742100081136', price: 60 }, 'colonia', now)?.change ?? null).toBeNull();
  });
  it('compares the list between stores on the same products only', () => {
    const list = [item('Leche'), { ...item('Arroz'), qty: 2 }, item('Huevos'), item('Pan')];
    const c = compareFromMemory(memory, list, now)!;
    expect(c).toMatchObject({ compared: 3, listed: 4 });
    expect(c.totals).toEqual([{ store: 'walmart', total: 38 + 152 + 128 }, { store: 'colonia', total: 44 + 160 + 140 }]);
    expect(compareFromMemory(memory, [item('Leche'), item('Pan')], now)).toBeNull();
  });
  it('says which store is cheaper for what they buy', () => {
    const levels = storeLevels(memory, now);
    expect(levels.map((l) => l.store)).toEqual(['walmart', 'colonia']);
    expect(levels[0].level).toBeLessThan(0);
    expect(levels[1].level).toBeGreaterThan(0);
  });
  it('keeps a price list of what is bought again', () => {
    const book = priceBook(memory, now, 10);
    expect(book.map((b) => b.name)).not.toContain('Pan');
    expect(book.find((b) => b.name === 'Leche')!.stores.map((s) => s.store)).toEqual(['walmart', 'colonia']);
  });
  it('sums up a trip against the ones before it', () => {
    const today = trip(0, 'colonia', [['Leche', 43], ['Café', 130], ['Huevos', 100]]);
    const r = recapTrip(today, [...trips, today]);
    expect(r.versusUsual).toBeCloseTo(273 - (364 + 263) / 2);
    expect(r.up.map((i) => i.name)).toEqual(['Café']);
    expect(r.down.map((i) => i.name)).toEqual(['Huevos']);
    expect(recapTrip(trips[1], trips).versusUsual).toBeNull();
  });
});

describe('a store that publishes no prices', () => {
  const inCart = (name: string, price: number | undefined, extra: Partial<Item> = {}): Item => ({ id: name, name, qty: 1, category: 'dairy', addedBy: 'x', createdAt: 0, checked: true, price, ...extra });

  it('is a store like the others, except for searching', () => {
    expect(storeDef('supercoop').name).toBe('SuperCoop');
    expect([...SEARCH_STORES, ...LIVE_STORES].some((s) => s.id === 'supercoop')).toBe(false);
    // The dots tell stores apart by their letters as well as their colour.
    expect(new Set(STORES.map((s) => s.short)).size).toBe(STORES.length);
    expect(new Set(STORES.map((s) => s.color)).size).toBe(STORES.length);
  });
  it('knows its own prices from the ones borrowed from another store', () => {
    expect(isBorrowed(inCart('Leche', 42, { priceStore: 'walmart' }), 'supercoop')).toBe(true);
    expect(isBorrowed(inCart('Leche', 42, { priceStore: 'walmart' }), 'walmart')).toBe(false);
    // Read off the shelf, whatever it started out as.
    expect(isBorrowed(inCart('Leche', 45, { priceStore: 'walmart', typed: true }), 'supercoop')).toBe(false);
    expect(isBorrowed(inCart('Leche', undefined, { priceStore: 'walmart' }), 'supercoop')).toBe(false);
  });
  it('learns only what was really paid there', () => {
    const cart = [inCart('Leche', 42, { priceStore: 'walmart' }), inCart('Huevos', 150, { priceStore: 'walmart', typed: true }), inCart('Queso', 80)];
    const items = cart.map((i) => toTripItem(i, 'supercoop'));
    expect(items.map((i) => i.guess ?? false)).toEqual([true, false, false]);
    const today: Trip = { id: 't', date: now, store: 'supercoop', items, total: 272, by: 'x' };
    const memory = rememberPrices([today, trip(9, 'colonia', [['Leche', 44], ['Huevos', 130], ['Queso', 84]])]);
    expect(memory.find({ name: 'Leche' })!.paid.map((p) => p.store)).toEqual(['colonia']);
    expect(memory.find({ name: 'Huevos' })!.paid.map((p) => p.store)).toEqual(['supercoop', 'colonia']);
    // Nor does the borrowed one count as a price that moved.
    const all = [today, trip(9, 'colonia', [['Leche', 60], ['Huevos', 130]])];
    expect(priceChanges(all).map((c) => c.name)).toEqual(['Huevos']);
    expect(recapTrip(today, all).down).toEqual([]);
  });
  it('joins the comparison once it has prices of its own', () => {
    const memory = rememberPrices([trip(2, 'supercoop', [['Leche', 41], ['Arroz', 74], ['Huevos', 131]]), trip(9, 'colonia', [['Leche', 44], ['Arroz', 80], ['Huevos', 140]])]);
    const list = ['Leche', 'Arroz', 'Huevos'].map((name) => ({ name, qty: 1 }));
    expect(compareFromMemory(memory, list, now)!.totals).toEqual([{ store: 'supercoop', total: 246 }, { store: 'colonia', total: 264 }]);
    expect(judgePrice(memory, { name: 'Leche', price: 46, priceStore: 'colonia' }, 'colonia', now)!.cheaper).toMatchObject({ store: 'supercoop', price: 41 });
  });
});

describe('several things at once', () => {
  it('splits what is typed with commas', () => {
    expect(splitEntries('leche, 2 huevos y pan')).toEqual(['leche', '2 huevos', 'pan']);
    expect(splitEntries('arroz y frijoles')).toEqual(['arroz y frijoles']);
    expect(splitEntries('queso 1,5 lb')).toEqual(['queso 1,5 lb']);
  });
  it('reads a message pasted from a chat', () => {
    const chat = '[21/12/26, 9:14 a. m.] Ana: leche\n- Tomates x3\n1. pan molde\n☐ café\n\n2 aguacates.';
    expect(splitEntries(chat)).toEqual(['leche', 'Tomates x3', 'pan molde', 'café', '2 aguacates']);
  });
});

describe('meals', () => {
  it('puts what is in season first and leaves out what is not', () => {
    expect(mealsFor(12).slice(0, 3).map((m) => m.id)).toEqual(['nacatamales', 'torrejas', 'navidad']);
    expect(mealsFor(7).map((m) => m.id)).not.toContain('navidad');
    expect(mealsFor(12).map((m) => m.id)).not.toContain('lonchera');
  });
  it('scales to the people eating', () => {
    const eggs = (n: number) => forPeople(MEALS[0], n).find((i) => i.name === 'Huevos')!.qty;
    expect([eggs(2), eggs(4), eggs(6)]).toEqual([3, 6, 9]);
    expect(forPeople(MEALS[0], 2).every((i) => i.qty >= 1)).toBe(true);
  });
  it('knows the aisle of every ingredient', () => {
    const lost = MEALS.flatMap((m) => m.items).filter((i) => categorize(i.name) === 'other').map((i) => i.name);
    expect([...new Set(lost)]).toEqual([]);
    expect(categorize('Leche de coco')).toBe('pantry');
    expect(categorize('Rapadura de dulce')).toBe('pantry');
  });
  it('sees what is on the list already', () => {
    expect(isListed('Tomates', ['tomates lb'])).toBe(true);
    expect(isListed('Refresco 3 L', ['Refresco'])).toBe(true);
    expect(isListed('Pan molde', ['Panela'])).toBe(false);
  });
});

describe('the month', () => {
  const trips = [trip(1, 'colonia', [['Leche', 100]]), trip(8, 'colonia', [['Leche', 200]]), trip(15, 'colonia', [['Leche', 300]]), trip(40, 'walmart', [['Leche', 500]])];
  it('adds up day by day next to last month', () => {
    const p = monthPace(trips, now);
    expect(p.daysInMonth).toBe(31);
    expect(p.now).toHaveLength(21);
    expect([p.now[4], p.now[5], p.now[12], p.now[20]]).toEqual([0, 300, 500, 600]);
    expect(p.before).toHaveLength(30);
    expect(p.before[29]).toBe(500);
  });
  it('shares what is left between the trips still to come', () => {
    expect(tripRhythm(trips.slice(0, 3))).toBeCloseTo(7);
    // 1,400 left on the 21st at one trip a week: today's and one more.
    expect(suggestTripBudget(trips.slice(0, 3), 2000, now)).toEqual({ amount: 700, tripsLeft: 2 });
    expect(suggestTripBudget(trips.slice(0, 3), 500, now)).toBeNull();
    expect(suggestTripBudget(trips.slice(0, 1), 2000, now)).toBeNull();
  });
  it('remembers the aisle something was last moved to', () => {
    const moved = trips.map((t, i) => (i === 0 ? { ...t, items: [{ ...t.items[0], category: 'drinks' as const }] } : t));
    expect(knownNames(moved)[0].category).toBe('drinks');
  });
});
