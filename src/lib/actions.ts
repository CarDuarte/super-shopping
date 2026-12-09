import { categorize, categorizePath, storeDef } from './catalog';
import { db, getAll, newId } from './db';
import { cleanEan, matchScore, normalize, sameEan } from './match';
import { getPrefs } from './prefs';
import { livePricesAvailable, lookupEan, lookupEanAll } from './prices';
import type { CategoryId, Item, PriceHit, Product, StoreId, Trip, TripItem } from './types';

/** What the screens do to the data: add, check off, link a product, scan, finish a trip. */

export function me(): string {
  return getPrefs().name.trim() || '—';
}

export function addItem(name: string, extra: Partial<Item> = {}): Item {
  const clean = name.trim().replace(/\s+/g, ' ');
  const item: Item = {
    id: newId(),
    name: clean.charAt(0).toUpperCase() + clean.slice(1),
    qty: 1,
    category: categorize(clean),
    addedBy: me(),
    createdAt: Date.now(),
    checked: false,
    ...extra,
  };
  // If this wording was matched to a product before, bring its barcode and last price along.
  if (!item.ean) {
    const known = getAll('products').find((p) => p.alias === normalize(item.name));
    if (known) {
      item.ean = known.id;
      item.productName = known.name;
      item.image = known.image;
      const last = bestKnownPrice(known, getPrefs().store);
      if (last && item.price === undefined) { item.price = last.price; item.priceStore = last.store; }
    }
  }
  void db.set('items', item);
  return item;
}

export function bestKnownPrice(p: Product, prefer: StoreId): { price: number; store: StoreId; at: number } | null {
  const here = p.prices?.[prefer];
  if (here) return { ...here, store: prefer };
  let best: { price: number; store: StoreId; at: number } | null = null;
  for (const [store, v] of Object.entries(p.prices ?? {})) {
    if (v && (!best || v.at > best.at)) best = { ...v, store: store as StoreId };
  }
  return best;
}

export function setChecked(item: Item, checked: boolean) {
  void db.patch('items', item.id, { checked, checkedAt: checked ? Date.now() : undefined });
}

/** Remember a product and, optionally, what it cost somewhere and which list wording it answers to. */
export function rememberProduct(
  ean: string,
  info: { name: string; brand?: string; image?: string; category?: CategoryId; alias?: string },
  price?: { store: StoreId; price: number },
) {
  const id = cleanEan(ean);
  if (!id) return;
  const old = getAll('products').find((p) => sameEan(p.id, id));
  const product: Product = {
    ...old,
    id: old?.id ?? id,
    name: info.name || old?.name || id,
    brand: info.brand ?? old?.brand,
    image: info.image ?? old?.image,
    category: info.category ?? old?.category,
    alias: info.alias ?? old?.alias,
    prices: { ...old?.prices, ...(price ? { [price.store]: { price: price.price, at: Date.now() } } : {}) },
  };
  void db.set('products', product);
}

/** Attach a catalog product (and its price) to a list item. */
export function linkProduct(item: Item, hit: PriceHit) {
  void db.patch('items', item.id, {
    ean: hit.ean,
    productName: hit.name,
    image: hit.image,
    price: hit.price,
    priceStore: hit.store,
  });
  if (hit.ean) {
    rememberProduct(
      hit.ean,
      { name: hit.name, brand: hit.brand, image: hit.image, category: item.category, alias: normalize(item.name) },
      { store: hit.store, price: hit.price },
    );
  }
}

export function addFromHit(hit: PriceHit): Item {
  const item = addItem(hit.name, {
    category: categorizePath(hit.categoryPath, hit.name),
    ean: hit.ean,
    productName: hit.name,
    image: hit.image,
    price: hit.price,
    priceStore: hit.store,
  });
  if (hit.ean) rememberProduct(hit.ean, { name: hit.name, brand: hit.brand, image: hit.image, category: item.category }, { store: hit.store, price: hit.price });
  return item;
}

// ---------- barcode scanning ----------

export interface ScanInfo {
  ean: string;
  /** Product name, when the barcode is known to a store or was seen before. */
  name?: string;
  brand?: string;
  image?: string;
  /** Price at the store being shopped, when known. */
  price?: number;
  categoryPath?: string;
}

export type ScanOutcome =
  | { kind: 'checked'; item: Item; info: ScanInfo }
  | { kind: 'already'; item: Item; info: ScanInfo }
  | { kind: 'choose'; info: ScanInfo; candidates: Item[]; others: Item[] };

/**
 * Work out what a scanned barcode means for the list:
 *  1. an item already linked to this barcode -> check it off
 *  2. a wording this product was matched to before ("leche") -> check that item off
 *  3. exactly one item whose words all appear in the product name -> check it off
 *  otherwise let the person choose, and remember the answer for next time.
 */
export async function resolveScan(rawEan: string, store: StoreId): Promise<ScanOutcome> {
  const ean = cleanEan(rawEan);
  const known = getAll('products').find((p) => sameEan(p.id, ean));
  let hit: PriceHit | null = null;
  if (livePricesAvailable()) {
    if (storeDef(store).host) hit = await lookupEan(store, ean).catch(() => null);
    // Not sold online by this store (or shopping somewhere without a catalog): another store
    // can still tell us what the product is, just not what it costs here.
    if (!hit && !known) {
      const elsewhere = (await lookupEanAll(ean).catch(() => []))[0];
      if (elsewhere) hit = { ...elsewhere, price: 0 };
    }
  }
  const info: ScanInfo = {
    ean,
    name: hit?.name ?? known?.name,
    brand: hit?.brand ?? known?.brand,
    image: hit?.image ?? known?.image,
    price: hit?.price || known?.prices?.[store]?.price,
    categoryPath: hit?.categoryPath,
  };

  const all = getAll('items');
  const open = all.filter((i) => !i.checked);
  let item = open.find((i) => sameEan(i.ean, ean));
  if (!item && known?.alias) item = open.find((i) => normalize(i.name) === known.alias);
  if (!item) {
    const inCart = all.find((i) => i.checked && sameEan(i.ean, ean));
    if (inCart) return { kind: 'already', item: inCart, info };
  }
  let candidates: Item[] = [];
  if (!item && info.name) {
    // Items linked to another barcode count too: people swap brands at the shelf.
    const scored = open
      .map((i) => ({ i, s: matchScore(i.name, info.name!) }))
      .filter((x) => x.s >= 0.5)
      .sort((a, b) => b.s - a.s);
    const sure = scored.filter((x) => x.s >= 0.99);
    if (sure.length === 1) item = sure[0].i;
    candidates = scored.map((x) => x.i);
  }
  if (item) {
    checkOffWithScan(item, info, store);
    return { kind: 'checked', item, info };
  }
  return { kind: 'choose', info, candidates, others: open.filter((i) => !candidates.includes(i)) };
}

/** Check an item off using what the scan found, and learn the pairing. */
export function checkOffWithScan(item: Item, info: ScanInfo, store: StoreId) {
  void db.patch('items', item.id, {
    checked: true,
    checkedAt: Date.now(),
    ean: info.ean,
    productName: info.name ?? item.productName,
    image: info.image ?? item.image,
    ...(info.price ? { price: info.price, priceStore: store } : {}),
  });
  rememberProduct(
    info.ean,
    { name: info.name ?? item.name, brand: info.brand, image: info.image, category: item.category, alias: normalize(item.name) },
    info.price ? { store, price: info.price } : undefined,
  );
}

/** A scanned product that wasn't on the list goes straight into the cart. */
export function addScannedToCart(info: ScanInfo, store: StoreId, typedName?: string): Item {
  const name = typedName?.trim() || info.name || info.ean;
  const item = addItem(name, {
    category: categorizePath(info.categoryPath, name),
    checked: true,
    checkedAt: Date.now(),
    ean: info.ean,
    productName: info.name,
    image: info.image,
    ...(info.price ? { price: info.price, priceStore: store } : {}),
  });
  rememberProduct(info.ean, { name, brand: info.brand, image: info.image, category: item.category }, info.price ? { store, price: info.price } : undefined);
  return item;
}

// ---------- finishing a trip ----------

export function cartTotal(items: Item[]): number {
  return items.filter((i) => i.checked).reduce((s, i) => s + (i.price ?? 0) * i.qty, 0);
}

export function finishTrip(opts: { store: StoreId; date: number; receiptTotal?: number }): Trip | null {
  const cart = getAll('items').filter((i) => i.checked);
  if (!cart.length) return null;
  const items: TripItem[] = cart.map((i) => ({
    name: i.name,
    qty: i.qty,
    price: i.price ?? 0,
    category: i.category,
    ean: i.ean,
    productName: i.productName,
    addedBy: i.addedBy,
  }));
  const sum = Math.round(items.reduce((s, i) => s + i.price * i.qty, 0) * 100) / 100;
  const trip: Trip = { id: newId(), date: opts.date, store: opts.store, items, total: opts.receiptTotal ?? sum, by: me() };
  void db.set('trips', trip);
  for (const i of cart) {
    // What was paid becomes the remembered price for this store.
    if (i.ean && i.price) {
      rememberProduct(i.ean, { name: i.productName ?? i.name, image: i.image, category: i.category }, { store: opts.store, price: i.price });
    }
    void db.remove('items', i.id);
  }
  return trip;
}

/** Put a past trip's items back on the list. */
export function repeatTrip(trip: Trip) {
  const onList = new Set(getAll('items').map((i) => normalize(i.name)));
  for (const i of trip.items) {
    if (onList.has(normalize(i.name))) continue;
    addItem(i.name, { qty: i.qty, category: i.category, price: i.price, priceStore: trip.store, ean: i.ean, productName: i.productName });
  }
}

export function tripsToCsv(trips: Trip[]): string {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = [['fecha', 'tienda', 'producto', 'categoria', 'cantidad', 'precio', 'total', 'agregado_por'].join(',')];
  for (const t of [...trips].sort((a, b) => a.date - b.date)) {
    for (const i of t.items) {
      rows.push([new Date(t.date).toISOString().slice(0, 10), storeDef(t.store).name, i.name, i.category, i.qty, i.price, (i.price * i.qty).toFixed(2), i.addedBy ?? ''].map(esc).join(','));
    }
  }
  return rows.join('\n');
}
