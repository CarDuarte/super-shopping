import { db, getAll, newId } from './db';
import type { CategoryId, StoreId, Trip, TripItem } from './types';

/** Sample trips so the Spending screen can be explored before there is real history. Removable. */

const BASKET: [string, CategoryId, number, number][] = [
  // name, category, base price (L), chance of being in a trip
  ['Leche entera 1 L', 'dairy', 42, 0.9], ['Huevos cartón 30', 'dairy', 135, 0.7], ['Queso semiseco lb', 'dairy', 78, 0.5],
  ['Mantequilla crema', 'dairy', 38, 0.5], ['Pechuga de pollo lb', 'meat', 62, 0.8], ['Carne molida lb', 'meat', 85, 0.6],
  ['Chuleta de cerdo lb', 'meat', 74, 0.35], ['Tortillas de maíz', 'bakery', 22, 0.8], ['Pan molde', 'bakery', 58, 0.6],
  ['Arroz 5 lb', 'pantry', 78, 0.45], ['Frijoles rojos 4 lb', 'pantry', 96, 0.4], ['Aceite vegetal 1.5 L', 'pantry', 112, 0.3],
  ['Café molido 400 g', 'pantry', 98, 0.35], ['Azúcar 5 lb', 'pantry', 64, 0.3], ['Plátanos', 'produce', 5, 0.8],
  ['Tomates lb', 'produce', 16, 0.8], ['Cebolla lb', 'produce', 14, 0.6], ['Aguacates', 'produce', 18, 0.5],
  ['Papas lb', 'produce', 13, 0.5], ['Refresco 3 L', 'drinks', 52, 0.5], ['Jugo de naranja', 'drinks', 68, 0.35],
  ['Agua botellón', 'drinks', 45, 0.4], ['Galletas', 'snacks', 34, 0.45], ['Churros', 'snacks', 28, 0.4],
  ['Detergente 2 kg', 'cleaning', 145, 0.25], ['Cloro', 'cleaning', 32, 0.25], ['Papel higiénico 12', 'personal', 168, 0.3],
  ['Shampoo', 'personal', 124, 0.2], ['Pasta dental', 'personal', 56, 0.25], ['Helado 1 L', 'frozen', 118, 0.2],
  // What it takes for there to be something to cook
  ['Repollo', 'produce', 26, 0.45], ['Chile dulce', 'produce', 7, 0.55], ['Zanahorias lb', 'produce', 12, 0.4], ['Limones', 'produce', 4, 0.45],
  ['Salsa de tomate', 'pantry', 16, 0.35], ['Espagueti 200 g', 'pantry', 14, 0.35], ['Jamón', 'meat', 62, 0.3], ['Quesillo lb', 'dairy', 74, 0.25],
];

/** How the sample household walks each store. */
const ROUTES: Partial<Record<StoreId, CategoryId[]>> = {
  colonia: ['bakery', 'produce', 'meat', 'dairy', 'frozen', 'pantry', 'snacks', 'drinks', 'cleaning', 'personal'],
  walmart: ['personal', 'cleaning', 'drinks', 'snacks', 'pantry', 'frozen', 'dairy', 'meat', 'bakery', 'produce'],
};

function rand(seed: { v: number }): number {
  seed.v = (seed.v * 1664525 + 1013904223) % 4294967296;
  return seed.v / 4294967296;
}

export function loadDemoData(names: string[]) {
  const seed = { v: 20261209 };
  const now = Date.now();
  const stores: StoreId[] = ['colonia', 'colonia', 'walmart', 'paiz', 'pricesmart', 'colonia', 'walmart'];
  const people = names.length ? names : ['Yo', 'Pareja'];
  // Counted back from the day before yesterday, so there's always something left in the kitchen.
  const days: number[] = [];
  for (let d = 2; d <= 172; d += 6 + Math.floor(rand(seed) * 6)) days.unshift(d);
  for (const daysAgo of days) {
    const store = stores[Math.floor(rand(seed) * stores.length)];
    const storeFactor = store === 'pricesmart' ? 0.93 : store === 'walmart' ? 0.97 : store === 'paiz' ? 1.02 : 1;
    // Prices creep up about 7% over the half year, with some noise.
    const drift = 1 + ((172 - daysAgo) / 172) * 0.07;
    const items: TripItem[] = [];
    for (const [name, category, base, chance] of BASKET) {
      if (rand(seed) > chance) continue;
      const price = Math.round(base * storeFactor * drift * (0.97 + rand(seed) * 0.06) * 100) / 100;
      const qty = base < 25 ? 2 + Math.floor(rand(seed) * 5) : rand(seed) < 0.2 ? 2 : 1;
      items.push({ name, category, price, qty, addedBy: people[Math.floor(rand(seed) * people.length)] });
    }
    if (!items.length) continue;
    const trip: Trip = {
      id: 'demo-' + newId(),
      date: now - daysAgo * 86400000 - Math.floor(rand(seed) * 6) * 3600000,
      store,
      items,
      total: Math.round(items.reduce((s, i) => s + i.price * i.qty, 0) * 100) / 100,
      by: people[0],
      route: ROUTES[store]?.filter((id) => items.some((i) => i.category === id)),
      demo: true,
    };
    void db.set('trips', trip);
  }
}

export function clearDemoData() {
  for (const t of getAll('trips')) if (t.demo) void db.remove('trips', t.id);
}

export function hasDemoData(trips: Trip[]): boolean {
  return trips.some((t) => t.demo);
}
