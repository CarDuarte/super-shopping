import { describe, expect, it } from 'vitest';
import { categorize, categorizePath } from '../catalog';
import { budgetStatus, byCategory, byMonth, priceChanges, summarize, topProducts, usualsDue } from '../insights';
import { matchScore, parseEntry, parseSize, sameEan } from '../match';
import { isValidHouseholdCode, newHouseholdCode } from '../db';
import { groupByProduct } from '../prices';
import type { Trip } from '../types';

const DAY = 86400000;
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();

function trip(date: number, store: Trip['store'], items: [string, number, number, Trip['items'][0]['category']][], total?: number): Trip {
  const list = items.map(([name, price, qty, category]) => ({ name, price, qty, category }));
  return { id: String(date) + store, date, store, items: list, total: total ?? list.reduce((s, i) => s + i.price * i.qty, 0), by: 'x' };
}

describe('matching', () => {
  it('matches a short list entry to a full product name', () => {
    expect(matchScore('leche', 'Leche Entera Sula Uht 1 L')).toBe(1);
    expect(matchScore('huevos', 'Huevo Grande Blanco 30 Unidades')).toBe(1);
    expect(matchScore('leche entera', 'Leche Deslactosada Dos Pinos')).toBe(0.5);
    expect(matchScore('pan', 'Pañales Huggies')).toBe(0);
  });
  it('reads quantities typed with the name', () => {
    expect(parseEntry('2 leche')).toEqual({ qty: 2, name: 'leche' });
    expect(parseEntry('tomates x3')).toEqual({ qty: 3, name: 'tomates' });
    expect(parseEntry('7up')).toEqual({ qty: 1, name: '7up' });
    expect(parseEntry('pan molde')).toEqual({ qty: 1, name: 'pan molde' });
  });
  it('reads sizes from product names', () => {
    expect(parseSize('Leche Sula 946 ml')).toEqual({ amount: 0.946, unit: 'L' });
    expect(parseSize('Leche Uht Sula Entera 0.946 Lt')).toEqual({ amount: 0.946, unit: 'L' });
    expect(parseSize('Leche En Polvo Ceteco 1600 Gr')).toEqual({ amount: 1.6, unit: 'kg' });
    expect(parseSize('Aguacate')).toBeNull();
  });
  it('treats a UPC and its zero-padded EAN as the same barcode', () => {
    expect(sameEan('041303018798', '0041303018798')).toBe(true);
    expect(sameEan('7421000811367', '7421000851189')).toBe(false);
  });
});

describe('categories', () => {
  it('guesses the aisle', () => {
    expect(categorize('Leche')).toBe('dairy');
    expect(categorize('papel higiénico')).toBe('personal');
    expect(categorize('Papel aluminio')).toBe('home');
    expect(categorize('Pan molde')).toBe('bakery');
    expect(categorize('Pañales')).toBe('baby');
    expect(categorize('Salsa de tomate')).toBe('pantry');
    expect(categorize('Aguacates')).toBe('produce');
    expect(categorize('Agua')).toBe('drinks');
    expect(categorize('Pasta dental')).toBe('personal');
    expect(categorize('Jugo de naranja')).toBe('drinks');
    expect(categorize('Helado de chocolate')).toBe('frozen');
    expect(categorize('Tornillos')).toBe('other');
  });
  it('uses the store category when there is one', () => {
    expect(categorizePath('/Lácteos/Leches/', 'Algo')).toBe('dairy');
    expect(categorizePath(undefined, 'Cerveza')).toBe('drinks');
  });
});

describe('spending', () => {
  const now = at(2026, 12, 9);
  const trips = [
    trip(at(2026, 12, 5), 'colonia', [['Leche', 44, 2, 'dairy'], ['Pollo', 70, 1, 'meat']]),
    trip(at(2026, 11, 28), 'walmart', [['Leche', 42, 1, 'dairy']]),
    trip(at(2026, 11, 6), 'walmart', [['Leche', 40, 1, 'dairy'], ['Arroz', 80, 1, 'pantry']]),
    trip(at(2026, 10, 20), 'paiz', [['Leche', 40, 1, 'dairy']]),
  ];
  it('totals the month and compares with the same days of last month', () => {
    const s = summarize(trips, 'month', now);
    expect(s.total).toBe(158);
    expect(s.trips).toBe(1);
    expect(s.prevTotal).toBe(120); // only the Nov 6 trip falls in Nov 1-9
    expect(s.delta).toBeCloseTo(38 / 120);
  });
  it('groups by month and category', () => {
    expect(byMonth(trips, 3, now).map((m) => m.total)).toEqual([40, 162, 158]);
    const cats = byCategory(trips);
    expect(cats[0].id).toBe('dairy');
    expect(cats.reduce((s, c) => s + c.share, 0)).toBeCloseTo(1);
  });
  it('spreads a receipt total over the lines so breakdowns add up', () => {
    const t = trip(now, 'colonia', [['A', 50, 1, 'dairy'], ['B', 50, 1, 'meat']], 110);
    const cats = byCategory([t]);
    expect(cats[0].total).toBeCloseTo(55);
    expect(cats[1].total).toBeCloseTo(55);
    expect(topProducts([t], 5).reduce((s, p) => s + p.total, 0)).toBeCloseTo(110);
  });
  it('tracks price changes of things bought again', () => {
    const leche = priceChanges(trips).find((c) => c.name === 'Leche')!;
    expect(leche.first).toBe(40);
    expect(leche.last).toBe(44);
    expect(leche.pct).toBeCloseTo(0.1);
  });
  it('suggests what is due and not on the list', () => {
    const rhythm = [0, 10, 20].map((d) => trip(now - (32 - d) * DAY, 'colonia', [['Huevos', 130, 1, 'dairy']]));
    expect(usualsDue(rhythm, [], now).map((u) => u.name)).toEqual(['Huevos']);
    const onList = [{ id: '1', name: 'huevos', qty: 1, category: 'dairy' as const, addedBy: 'x', createdAt: 0, checked: false }];
    expect(usualsDue(rhythm, onList, now)).toEqual([]);
  });
  it('rates the monthly budget', () => {
    expect(budgetStatus(trips, 5000, now).level).toBe('good');
    expect(budgetStatus(trips, 400, now).level).toBe('warning');
    expect(budgetStatus(trips, 100, now).level).toBe('critical');
  });
});

describe('price comparison', () => {
  it('puts the same barcode from different stores side by side, cheapest first', () => {
    const r = groupByProduct([
      { store: 'colonia', hits: [{ store: 'colonia', name: 'Leche Sula', ean: '7421000811367', price: 43.95 }] },
      { store: 'walmart', hits: [{ store: 'walmart', name: 'Leche Sula 1L', ean: '7421000811367', price: 42.4 }, { store: 'walmart', name: 'Otra', ean: '111', price: 9 }] },
      { store: 'paiz', hits: [], error: 'timeout' },
    ]);
    expect(r.compared).toHaveLength(1);
    expect(r.compared[0].offers.map((o) => o.store)).toEqual(['walmart', 'colonia']);
    expect(r.compared[0].spread).toBeCloseTo(1.55);
    expect(r.single.map((h) => h.name)).toEqual(['Otra']);
  });
});

describe('sharing', () => {
  it('generates household codes the database rules accept (20+ characters)', () => {
    const code = newHouseholdCode();
    expect(code.length).toBeGreaterThanOrEqual(20);
    expect(isValidHouseholdCode(code)).toBe(true);
    expect(newHouseholdCode()).not.toBe(code);
  });
});
