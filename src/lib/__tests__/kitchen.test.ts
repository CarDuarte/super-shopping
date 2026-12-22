import { describe, expect, it } from 'vitest';
import { categorize } from '../catalog';
import { mergeFields } from '../db';
import { foodById, foodOf, FOODS, foodsIn } from '../foods';
import { atHome, daysAgo, meetsIt, needsOf, planDinners, shelf, toBuy, worthAsking, type Plan } from '../kitchen';
import { isListed, MEALS } from '../meals';
import type { Item, Kitchen, Trip, TripItem } from '../types';

const DAY = 86400000;
const HOUR = 3600000;
// A Monday at noon, in December.
const now = new Date(2026, 11, 21, 12).getTime();

type Line = string | [string, number] | [string, number, Partial<TripItem>];

function trip(daysAgo: number, lines: Line[]): Trip {
  const items = lines.map((l): TripItem => {
    const [name, qty, extra] = typeof l === 'string' ? [l, 1, {}] : [l[0], l[1], l[2] ?? {}];
    return { name, qty, price: 50, category: categorize(name), ...extra };
  });
  return { id: 't' + daysAgo, date: now - daysAgo * DAY, store: 'colonia', items, total: 50 * items.length, by: 'Ana' };
}

function item(name: string, extra: Partial<Item> = {}): Item {
  return { id: name, name, qty: 1, category: categorize(name), addedBy: 'Ana', createdAt: now - HOUR, checked: false, ...extra };
}

const kitchen = (said: Omit<Kitchen, 'id'>): Kitchen => ({ id: 'kitchen', ...said });
const status = (food: string, trips: Trip[], said?: Kitchen, items: Item[] = [], at = now) => atHome(trips, items, said, at).get(food)?.status;
const plan = (trips: Trip[], said?: Kitchen, items: Item[] = [], at = now, people = 4): Plan => planDinners(atHome(trips, items, said, at), items, said, people, at);
const ids = (dinners: Plan['ready']) => dinners.map((d) => d.meal.id);
const all = (p: Plan) => [...ids(p.ready), ...ids(p.close), ...ids(p.rest)];
const meal = (id: string) => MEALS.find((m) => m.id === id)!;

describe('telling foods apart', () => {
  it('knows them however they were written', () => {
    const names: Record<string, string[]> = {
      frijol: ['Frijoles rojos 4 lb', 'frijoles', 'Frijol Rojo Naturas 800g', 'Frijoles fritos', 'bolsa de frijoles', 'Black beans'],
      huevo: ['Huevos cartón 30', 'Cartón de huevos', 'medio cartón de huevos', 'Huevos de granja', 'Huevo Grande Blanco 30 Unidades', 'Eggs 30', 'Large eggs'],
      leche: ['Leche entera 1 L', 'Leche Sula 946 ml', 'Leche deslactosada', 'Whole milk'],
      lechecoco: ['Leche de coco', 'LECHE DE COCO 400 ml', 'Coconut milk'],
      tomate: ['Tomates lb', 'lb de tomate', '3 tomates', 'Tomate pera', 'Tomatoes'],
      salsatomate: ['Salsa de tomate', 'Salsa De Tomate Naturas 106 Gr', 'Pasta de tomate', 'Tomato sauce'],
      pollo: ['Pechuga de pollo lb', 'Piezas de pollo', 'Pollo entero congelado', 'Muslos', 'Alitas', '2 lb de pollo', 'Chicken breasts'],
      res: ['Carne para asar', 'Bistec de res', 'carne', 'Mano de piedra', 'Beef'],
      molida: ['Carne molida lb', 'Molida', 'Carne Molida De Res Especial', 'Carne de res molida', 'Ground beef'],
      cerdo: ['Carne de cerdo', 'Lomo de cerdo'],
      chuleta: ['Chuleta de cerdo lb', 'Chuletas ahumadas', 'Pork chops'],
      queso: ['Queso semiseco lb', 'Queso duro', 'Queso para freír', 'Queso', 'Queso con chile', 'Cheese'],
      quesillo: ['Quesillo lb', 'Queso mozzarella'],
      crema: ['Mantequilla crema', 'Mantequilla rala', 'Mantequilla de costal', 'Crema ácida', 'Sour cream'],
      tortilla: ['Tortillas de maíz', 'tortillas', 'Corn tortillas'],
      tortillaharina: ['Tortillas de harina', 'Tortillas para baleadas', 'Flour tortillas'],
      harina: ['Harina de trigo', 'Harina El Gallo 5 lb', 'Flour'],
      maseca: ['Maseca', 'Harina de maíz', 'Harina Maseca 4 lb'],
      platano: ['Plátanos', 'Plantains'],
      platanomaduro: ['Plátanos maduros', 'Maduros'],
      platanoverde: ['Plátano verde'],
      chile: ['Chile dulce', 'Chiles', 'Bell peppers'],
      ajo: ['Ajo', 'Cabeza de ajo', 'dientes de ajo', 'Garlic'],
      cebolla: ['Cebolla lb', 'Cebolla morada', 'Red onion'],
      arroz: ['Arroz 5 lb', '1 lb de arroz', 'Arroz Progreso Precocido 1800 Gr', 'Rice 5 lb'],
      pasta: ['Espagueti 200 g', 'Pasta La Moderna', 'Fideos', 'Spaghetti'],
      panmolde: ['Pan molde', 'Pan Bimbo blanco', 'Bread'],
      panhotdog: ['Pan para hot dog', 'Hot dog buns'],
      salchicha: ['Salchichas', 'Hot dogs'],
      atun: ['Atún', 'Lata de atún', 'Atún en agua', 'Can of tuna'],
      aceite: ['Aceite vegetal 1.5 L', 'Aceite de oliva', 'Olive oil'],
    };
    const wrong = Object.entries(names).flatMap(([id, list]) => list.filter((n) => foodOf(n)?.id !== id).map((n) => `${n}: ${foodOf(n)?.id}, not ${id}`));
    expect(wrong).toEqual([]);
  });
  it("isn't fooled by names that only start or end the same", () => {
    const others = [
      'Leche condensada', 'Leche de almendras', 'Leche de magnesia', 'Papas fritas', 'Papas Lays', 'Papaya', 'Huevos de chocolate', 'Crema dental', 'Crema de afeitar',
      'Crema de maní', 'Mantequilla de maní', 'Barra de mantequilla', 'Pasta dental', 'Pasta de dientes', 'Queso crema', 'Pan dulce', 'Pan de coco', 'Panela', 'Pechuga de pavo',
      'Sopa de pollo', 'Nuggets de pollo', 'Pollo rostizado', 'Arroz con leche', 'Harina de avena', 'Sal de uvas', 'Aceite de motor', 'Aceite de bebé', 'Chile en polvo',
      'Chile jalapeño', 'Ajo en polvo', 'Jugo de tomate', 'Cebollín', 'Tortilla chips', 'Yuca frita', 'Carne de soya', 'Green beans', 'Cream cheese', 'Banana bread',
      'Peanut butter', 'Detergente 2 kg', 'Café molido 400 g', 'Canela molida', 'Croquetas de pollo para gato', 'Refrescante bucal', 'Carnes frías',
      'Aceite para carro', 'Semilla de cilantro', 'Pechuga empanizada', 'Guineos maduros', 'Mantequilla con sal', 'Butter', 'Gatorade limón', 'Pollo frito', 'Fried rice',
    ];
    expect(others.filter((n) => foodOf(n)).map((n) => `${n}: ${foodOf(n)!.id}`)).toEqual([]);
  });
  it('sees both things when a line has two', () => {
    expect(foodsIn('Tomate y cebolla').map((f) => f.id)).toEqual(['tomate', 'cebolla']);
    expect(foodsIn('Pan con jamón y queso')).toEqual([]);
  });
  it('recognises everything the dinners are made of, and its own names', () => {
    const lost = MEALS.filter((m) => m.minutes).flatMap((m) => m.items).filter((i) => !foodOf(i.name)).map((i) => i.name);
    expect(lost).toEqual([]);
    expect(FOODS.filter((f) => foodOf(f.name)?.id !== f.id).map((f) => f.id)).toEqual([]);
    expect(new Set(FOODS.map((f) => f.id)).size).toBe(FOODS.length);
    expect(FOODS.flatMap((f) => f.like ?? []).filter((id) => !foodById(id))).toEqual([]);
  });
  it('goes by the food for what is on the list too', () => {
    expect(isListed('Cebolla morada', ['Cebolla lb'])).toBe(true);
    expect(isListed('Plátanos maduros', ['Plátanos'])).toBe(true);
    expect(isListed('Plátanos maduros', ['Plátanos verdes'])).toBe(false);
    expect(isListed('Leche de coco', ['Leche entera 1 L'])).toBe(false);
    expect(isListed('Papas', ['Papas fritas'])).toBe(false);
  });
});

describe("what's probably at home", () => {
  it('lasts as long as that kind of thing does', () => {
    const week = [trip(6, ['Pechuga de pollo lb', 'Tomates lb', 'Arroz 5 lb', 'Huevos cartón 30'])];
    expect([status('pollo', week), status('tomate', week), status('arroz', week), status('huevo', week)]).toEqual(['maybe', 'there', 'there', 'there']);
    const yesterday = [trip(1, ['Pechuga de pollo lb'])];
    expect(status('pollo', yesterday)).toBe('there');
    const month = [trip(30, ['Pechuga de pollo lb', 'Tomates lb', 'Arroz 5 lb', 'Huevos cartón 30'])];
    expect([status('pollo', month), status('tomate', month), status('arroz', month), status('huevo', month)]).toEqual(['gone', 'gone', 'there', 'gone']);
    expect(status('pollo', [])).toBeUndefined();
  });
  it('says what the guess rests on', () => {
    const chicken = atHome([trip(3, ['Pechuga de pollo lb'])], [], undefined, now).get('pollo')!;
    expect(chicken).toMatchObject({ name: 'Pechuga de pollo lb', qty: 1, why: 'bought', at: now - 3 * DAY, status: 'there', soon: true });
    expect(atHome([trip(1, ['Pechuga de pollo lb'])], [], undefined, now).get('pollo')!.soon).toBe(false);
  });
  it('keeps longer in the freezer', () => {
    expect(status('pollo', [trip(20, ['Pollo congelado'])])).toBe('there');
    expect(status('pescado', [trip(20, [['Tilapia', 1, { category: 'frozen' }]])])).toBe('there');
  });
  it("follows the household's own rhythm where it's known", () => {
    // They get through a bag of rice every ten days: after two weeks it's probably gone, though rice lasts others a month.
    const quick = [54, 44, 34, 24, 14].map((d) => trip(d, ['Arroz 5 lb']));
    expect(status('arroz', [trip(14, ['Arroz 5 lb'])])).toBe('there');
    expect(status('arroz', quick)).toBe('maybe');
    // And eggs last this one a month.
    const slow = [140, 110, 80, 50, 20].map((d) => trip(d, ['Huevos cartón 30']));
    expect(status('huevo', [trip(20, ['Huevos cartón 30'])])).toBe('maybe');
    expect(status('huevo', slow)).toBe('there');
  });
  it('lasts longer when more was bought, unless it goes bad', () => {
    const rice = (qty: number) => [50, 40, 30].map((d) => trip(d, ['Arroz 5 lb'])).concat(trip(20, [['Arroz 5 lb', qty]]));
    expect([status('arroz', rice(1)), status('arroz', rice(2))]).toEqual(['maybe', 'there']);
    // One big bag is as good as two small ones.
    expect(status('arroz', [50, 40, 30].map((d) => trip(d, ['Arroz 5 lb'])).concat(trip(20, ['Arroz 10 lb'])))).toBe('there');
    const chicken = (qty: number) => [22, 15].map((d) => trip(d, ['Pollo'])).concat(trip(6, [['Pollo', qty]]));
    expect([status('pollo', chicken(1)), status('pollo', chicken(4))]).toEqual(['maybe', 'maybe']);
  });
  it("doubts what's back on the list, and counts on what's in the cart", () => {
    const rice = [trip(5, ['Arroz 5 lb'])];
    expect(status('arroz', rice, undefined, [item('Arroz')])).toBe('maybe');
    // It was on the list already when they went shopping, so that says nothing.
    expect(status('arroz', rice, undefined, [item('Arroz', { createdAt: now - 6 * DAY })])).toBe('there');
    expect(status('pollo', [], undefined, [item('Pollo', { checked: true })])).toBe('there');
  });
  it("leaves out what isn't food, whatever it's called", () => {
    const odd = [trip(1, [['Papas Pringles', 1, { category: 'snacks' }], ['Limón', 1, { category: 'drinks' }], ['Crema Nivea', 1, { category: 'personal' }], 'Detergente 2 kg'])];
    expect([...atHome(odd, [], undefined, now).keys()]).toEqual([]);
    // And from what's left, what no dinner of the season needs: there's orange juice at Christmas dinner only.
    const things = atHome([trip(1, ['Leche entera 1 L', 'Arroz', 'Jugo de naranja'])], [], undefined, now);
    expect(shelf(things, now).map((s) => s.food.id)).toEqual(['arroz', 'jugonaranja']);
    expect(shelf(things, new Date(2026, 6, 1).getTime()).map((s) => s.food.id)).toEqual(['arroz']);
  });
});

describe('correcting the guess', () => {
  const trips = [trip(2, ['Arroz 5 lb', 'Pollo', 'Plátanos'])];
  it('takes their word for it, the latest one', () => {
    expect(status('arroz', trips, kitchen({ out: { arroz: now - HOUR } }))).toBe('gone');
    expect(status('tomate', trips, kitchen({ has: { tomate: now - HOUR } }))).toBe('there');
    expect(status('arroz', trips, kitchen({ out: { arroz: now - 2 * HOUR }, has: { arroz: now - HOUR } }))).toBe('there');
    expect(status('arroz', trips, kitchen({ out: { arroz: now - HOUR }, has: { arroz: now - 2 * HOUR } }))).toBe('gone');
    // Taken back.
    expect(status('arroz', trips, kitchen({ out: { arroz: 0 } }))).toBe('there');
    expect(status('tomate', trips, kitchen({ has: { tomate: 0 } }))).toBeUndefined();
  });
  it('starts over when it is bought again', () => {
    const said = kitchen({ out: { arroz: now - 3 * DAY } });
    expect(status('arroz', trips, said)).toBe('there');
  });
  it("doesn't believe for ever that there is some", () => {
    const said = kitchen({ has: { tomate: now } });
    expect([3, 9, 30].map((d) => status('tomate', [], said, [], now + d * DAY))).toEqual(['there', 'maybe', 'gone']);
  });
  it('ends up the same on both phones, whichever arrives first', () => {
    // One says there's no rice while the other, with no signal, says there's tomato and then that there is rice.
    const said = [{ out: { arroz: 100 } }, { has: { tomate: 150 } }, { has: { arroz: 200 } }, { cooked: { baleadas: 300 } }, { out: { 'leche de coco': 50 } }];
    const merge = (order: number[]) => order.reduce((k, i) => mergeFields(k, said[i]), undefined as unknown);
    const whole = { out: { arroz: 100, 'leche de coco': 50 }, has: { tomate: 150, arroz: 200 }, cooked: { baleadas: 300 } };
    for (const order of [[0, 1, 2, 3, 4], [4, 3, 2, 1, 0], [2, 0, 4, 1, 3]]) expect(merge(order)).toEqual(whole);
    // Everything else is replaced, the way it always was.
    expect(mergeFields({ id: 'a', qty: 1, note: 'x', route: ['a', 'b'] }, { qty: 2, route: ['c'] })).toEqual({ id: 'a', qty: 2, note: 'x', route: ['c'] });
  });
});

describe('what to cook tonight', () => {
  const shopped = [trip(1, ['Arroz 5 lb', 'Frijoles rojos 4 lb', 'Huevos cartón 30', 'Queso semiseco lb', 'Mantequilla crema', 'Tortillas de maíz', 'Cebolla lb', 'Tomates lb', 'Plátanos', 'Carne molida lb', 'Salsa de tomate', 'Papas lb', 'Repollo'])];

  it("puts what can be made now first, then what's nearly there", () => {
    const p = plan(shopped);
    expect(ids(p.ready)).toEqual(expect.arrayContaining(['huevos', 'catrachas', 'casamiento', 'enchiladas']));
    expect(p.ready.every((d) => d.missing.length === 0)).toBe(true);
    // Only the pepper is missing.
    expect(p.close.find((d) => d.meal.id === 'molida')!.missing.map((n) => n.name)).toEqual(['Chile dulce']);
    expect(p.close.every((d) => d.missing.length <= 2)).toBe(true);
    const missing = p.close.map((d) => d.missing.length);
    expect(missing).toEqual([...missing].sort());
    expect(p.rest.every((d) => d.missing.length > 2)).toBe(true);
  });
  it('takes oil and salt for granted until someone says otherwise', () => {
    const need = (said?: Kitchen, items: Item[] = [], trips = shopped) => needsOf(meal('catrachas'), 4, atHome(trips, items, said, now), items).find((n) => n.name === 'Aceite')!;
    expect(need().status).toBe('there');
    expect(need(undefined, [], [trip(170, ['Aceite vegetal 1.5 L'])]).status).toBe('there');
    expect(need(kitchen({ out: { aceite: now } })).status).toBe('missing');
    expect(need(undefined, [item('Aceite')]).status).toBe('maybe');
  });
  it('leaves out what is not a dinner, and what is out of season', () => {
    expect(all(plan(shopped)).filter((id) => ['lonchera', 'cumple', 'desayuno', 'torrejas'].includes(id))).toEqual([]);
    expect(all(plan(shopped))).toContain('nacatamales');
    const july = new Date(2026, 6, 21, 12).getTime();
    expect(all(plan([], undefined, [], july))).not.toContain('nacatamales');
    expect(all(plan([], undefined, [], july))).not.toContain('pescado');
    expect(all(plan([], undefined, [], new Date(2026, 2, 21, 12).getTime()))).toContain('pescado');
  });
  it('uses what is about to go bad', () => {
    const trips = [trip(3, ['Pechuga de pollo lb', 'Lechuga', 'Pepino', 'Tomates lb', 'Limones']), trip(0, ['Tortillas de maíz', 'Frijoles', 'Queso', 'Arroz', 'Huevos', 'Cebolla', 'Mantequilla crema', 'Pan molde', 'Jamón', 'Queso amarillo'])];
    // Whatever the day, and with everything else there too.
    for (let d = 0; d < 7; d++) expect(plan(trips.map((t) => ({ ...t, date: t.date + d * DAY })), undefined, [], now + d * DAY).ready[0].meal.id).toBe('plancha');
  });
  it('only asks to buy what is neither at home nor on the list, for as many as are eating', () => {
    const items = [item('Chile dulce')];
    const home = atHome(shopped, items, undefined, now);
    expect(toBuy(needsOf(meal('molida'), 4, home, items))).toEqual([]);
    const buy = toBuy(needsOf(meal('chuletas'), 6, home, items));
    // The plantains and the tomatoes are at home.
    expect(buy.map((n) => [n.name, n.qty])).toEqual([['Chuleta de cerdo', 6], ['Limones', 3]]);
  });
  it('accepts what does the same job', () => {
    const home = atHome([trip(1, ['Tortillas de harina', 'Maseca', 'Quesillo'])], [], undefined, now);
    const state = (id: string, name: string) => needsOf(meal(id), 4, home, []).find((n) => n.name === name)!;
    expect(state('baleadas', 'Harina de trigo')).toMatchObject({ status: 'there', stock: { name: 'Tortillas de harina' } });
    expect(state('catrachas', 'Tortillas de maíz')).toMatchObject({ status: 'there', stock: { name: 'Maseca' } });
    expect(state('catrachas', 'Queso duro').status).toBe('there');
    // With both at home it's the cheese itself, and once that's gone, the one standing in for it.
    const both = [trip(1, ['Queso duro', 'Quesillo'])];
    const cheese = (said?: Kitchen) => meetsIt(needsOf(meal('catrachas'), 4, atHome(both, [], said, now), []).find((n) => n.name === 'Queso duro')!)!.id;
    expect([cheese(), cheese(kitchen({ out: { queso: now } }))]).toEqual(['queso', 'quesillo']);
    // But not the other way round: semi-dry cheese doesn't melt.
    expect(needsOf(meal('quesillo'), 4, atHome([trip(1, ['Queso duro'])], [], undefined, now), []).find((n) => n.name === 'Quesillo')!.status).toBe('missing');
  });
});

describe('once it is cooked', () => {
  const trips = [trip(2, ['Carne molida lb', 'Arroz 5 lb', 'Papas lb', 'Tomates lb', 'Cebolla lb', 'Chile dulce', 'Espagueti 200 g', ['Atún', 4], 'Salsa de tomate', 'Tortillas de maíz', 'Huevos cartón 30'])];
  const cooked = (id: string, at = now - HOUR) => kitchen({ cooked: { [id]: at } });

  it('counts what was fresh as used, and the rice as still there', () => {
    const home = atHome(trips, [], cooked('molida'), now);
    expect(['molida', 'tomate', 'chile'].map((f) => home.get(f)!.status)).toEqual(['gone', 'gone', 'gone']);
    expect(home.get('molida')).toMatchObject({ why: 'cooked', meal: { id: 'molida' } });
    expect(['arroz', 'papa', 'cebolla', 'huevo', 'tortilla'].map((f) => home.get(f)!.status)).toEqual(Array(5).fill('there'));
  });
  it('takes one pack of what comes in packs', () => {
    const home = atHome(trips, [], cooked('atun'), now);
    expect([home.get('pasta')!.status, home.get('atun')!.status]).toEqual(['gone', 'there']);
  });
  it('believes them if some was left, and starts over with the next trip', () => {
    expect(status('tomate', trips, { ...cooked('molida'), has: { tomate: now } })).toBe('there');
    expect(status('tomate', [...trips, trip(0, ['Tomates lb'])], cooked('molida'))).toBe('there');
  });
  it("doesn't suggest the same thing the next day", () => {
    const last = new Date(2026, 11, 20, 21).getTime();
    const p = plan(trips, cooked('molida', last));
    expect(all(p)).not.toContain('molida');
    expect(p.yesterday.map((m) => m.id)).toEqual(['molida']);
    expect(p.today).toEqual([]);
    // Fifteen hours later it's the next day; the day after that it can come back.
    expect(all(plan(trips, cooked('molida', last), [], now + DAY))).toContain('molida');
    expect(plan(trips, cooked('molida')).today.map((m) => m.id)).toEqual(['molida']);
    expect(plan(trips, kitchen({ cooked: { molida: 0 } })).today).toEqual([]);
  });
});

describe('with little to go by', () => {
  it('still has ideas on day one, the simplest first, and knows what to ask about', () => {
    const p = plan([]);
    expect([p.ready.length, p.close.length]).toEqual([0, 0]);
    expect(p.rest.length).toBeGreaterThan(20);
    expect(p.rest[0].missing.length).toBeLessThanOrEqual(3);
    const ask = worthAsking(p, 8).map((f) => f.id);
    expect(ask).toHaveLength(8);
    expect(ask).toEqual(expect.arrayContaining(['tortilla', 'frijol', 'tomate']));
    // Saying yes to a few is enough for a dinner to come up.
    const said = kitchen({ has: { tortilla: now, frijol: now, queso: now } });
    expect(ids(plan([], said).ready)).toEqual(['catrachas']);
  });
  it('is the same idea on both phones, but not every day', () => {
    const has = kitchen({ has: Object.fromEntries(FOODS.map((f) => [f.id, now])) });
    const first = (at: number) => plan([], has, [], at).ready[0].meal.id;
    expect(first(now)).toBe(first(now + 5 * HOUR));
    expect(new Set([0, 1, 2, 3].map((d) => first(now + d * DAY))).size).toBeGreaterThan(1);
  });
  it('counts days on the calendar', () => {
    const at = (d: number, h: number) => new Date(2026, 11, d, h).getTime();
    expect([daysAgo(at(20, 23), at(21, 6)), daysAgo(at(21, 6), at(21, 23)), daysAgo(at(14, 12), at(21, 6)), daysAgo(at(22, 1), at(21, 23))]).toEqual([1, 0, 7, 0]);
  });
});
