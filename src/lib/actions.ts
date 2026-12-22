import { LIVE_STORES, categorize, categorizePath, storeDef } from './catalog';
import { db, getAll, newId } from './db';
import type { Stock } from './kitchen';
import { cleanEan, matchScore, normalize, parseEntry, sameEan, splitEntries } from './match';
import type { Ingredient, Meal } from './meals';
import { isBorrowed, memoryOf, toTripItem } from './memory';
import { getPrefs } from './prefs';
import { livePricesAvailable, lookupEan, lookupEanAll, priceLine, searchStore } from './prices';
import { routeOf } from './route';
import type { CategoryId, Item, Kitchen, PriceHit, Product, StoreId, Trip } from './types';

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
  // Bought before: it goes to the aisle it was in, at what it last cost here (or elsewhere).
  const before = memoryOf(getAll('trips')).find(item);
  if (before) {
    if (!extra.category) item.category = before.category;
    const paid = before.paid.find((p) => p.store === getPrefs().store) ?? before.paid[0];
    // An old price is better than none, but not better than asking the stores.
    const worth = paid && (Date.now() - paid.at < 120 * 86400000 || !livePricesAvailable());
    if (worth && item.price === undefined && !item.checked) { item.price = paid.price; item.priceStore = paid.store; }
  }
  void db.set('items', item);
  if (item.price === undefined && !item.checked) void autoPrice(item);
  return item;
}

/** What adding did, so it can be said and undone. */
export interface Added {
  added: Item[];
  /** Was on the list already and got more of it. */
  more: { item: Item; was: number }[];
}

/**
 * Add what was typed, one thing or several. One that's on the list already gets more of it, unless
 * a whole list was pasted: then it was only mentioned twice.
 */
export function addText(text: string): Added {
  const entries = splitEntries(text).map(parseEntry).filter((e) => e.name);
  const added: Item[] = [];
  const more: Added['more'] = [];
  for (const { name, qty } of entries) {
    const dup = [...getAll('items').filter((i) => !i.checked), ...added].find((i) => normalize(i.name) === normalize(name));
    if (!dup) added.push(addItem(name, { qty }));
    else if (entries.length === 1) {
      more.push({ item: { ...dup, qty: dup.qty + qty }, was: dup.qty });
      void db.patch('items', dup.id, { qty: dup.qty + qty });
    }
  }
  return { added, more };
}

export function undoAdd({ added, more }: Added) {
  for (const i of added) void db.remove('items', i.id);
  for (const { item, was } of more) void db.patch('items', item.id, { qty: was });
}

/** What a meal is missing, with a note of what it's for. */
export function addFor(needs: Ingredient[], note: string): Added {
  return { added: needs.map((i) => addItem(i.name, { qty: i.qty, note })), more: [] };
}

// ---------- what's said about the kitchen ----------

/**
 * Writes down when something was said, and returns how to take it back. Only that number is sent, so
 * whatever the other phone says meanwhile stays. It counts as later than what it contradicts even if
 * the other phone's clock runs ahead: otherwise the tap would seem to do nothing.
 */
function say(what: 'out' | 'has' | 'cooked', id: string, after = 0): () => void {
  const before = getAll('meta').find((m) => m.id === 'kitchen')?.[what]?.[id] ?? 0;
  const write = (at: number) => void db.patch('meta', 'kitchen', { [what]: { [id]: at } } satisfies Partial<Kitchen>);
  write(Math.max(Date.now(), after + 1));
  return () => write(before);
}

/** "We're out of this." */
export function sayOut(food: string, home: Map<string, Stock>): () => void {
  return say('out', food, home.get(food)?.at);
}

/** "We do have this." */
export function sayHas(food: string, home: Map<string, Stock>): () => void {
  return say('has', food, home.get(food)?.at);
}

/** "We cooked this." What it does to the food is worked out from the recipe. */
export function sayCooked(meal: Meal, home: Map<string, Stock>): () => void {
  return say('cooked', meal.id, Math.max(0, ...[...home.values()].map((s) => s.at)));
}

/** "No, we didn't", when it's too late to undo. */
export function notCooked(meal: Meal) {
  void db.patch('meta', 'kitchen', { cooked: { [meal.id]: 0 } });
}

// ---------- automatic prices ----------

/** Items whose prices are being fetched right now, so the list can say so. */
const pricing = new Set<string>();
/** Items already tried this session; a product no store carries isn't asked for again and again. */
const tried = new Set<string>();
const pricingListeners = new Set<() => void>();
let pricingSnapshot: ReadonlySet<string> = new Set();
let active = 0;
const waiting: (() => void)[] = [];

function pricingChanged() {
  pricingSnapshot = new Set(pricing);
  pricingListeners.forEach((fn) => fn());
}

export function subscribePricing(fn: () => void): () => void {
  pricingListeners.add(fn);
  return () => { pricingListeners.delete(fn); };
}

export function pricingNow(): ReadonlySet<string> {
  return pricingSnapshot;
}

/**
 * Fetch store prices for a list item that has none, without anyone opening it. Takes the price
 * at the store being shopped when it sells the product, otherwise the cheapest one found.
 */
export async function autoPrice(seed: Item): Promise<void> {
  const itemId = seed.id;
  if (!livePricesAvailable() || tried.has(itemId)) return;
  tried.add(itemId);
  pricing.add(itemId);
  pricingChanged();
  try {
    // A few at a time, so a long list doesn't flood the stores.
    if (active >= 3) await new Promise<void>((go) => waiting.push(go));
    else active++;
    try {
      const fresh = () => getAll('items').find((i) => i.id === itemId);
      // A just-added item may not have reached the shared copy yet.
      const before = fresh() ?? seed;
      if (!before || before.checked || before.price != null) return;
      const shop = getPrefs().store;
      if (storeDef(shop).searchOnly) {
        // Shopping somewhere without barcodes (PriceSmart): take its closest product by name.
        const hits = await searchStore(shop, before.name, 16).catch(() => []);
        const hit = hits.find((h) => matchScore(before.name, h.name) >= 0.99);
        const now = fresh();
        if (!now || now.price != null) return;
        if (hit) {
          void db.patch('items', now.id, { price: hit.price, priceStore: hit.store, typed: false });
          return;
        }
      }
      const line = await priceLine(before);
      // The list may have changed while the stores answered: never overwrite a price someone typed.
      const item = fresh();
      if (!item || item.price != null) return;
      const picks = Object.values(line.picks).filter(Boolean) as PriceHit[];
      if (!picks.length) return;
      const hit = line.picks[getPrefs().store] ?? picks.reduce((a, b) => (b.price < a.price ? b : a));
      // Only tie the item to a barcode when the match is certain; otherwise just take the price.
      if (line.exact) linkProduct(item, hit);
      else void db.patch('items', item.id, { price: hit.price, priceStore: hit.store, typed: false });
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  } catch {
    // No connection or a store that didn't answer: the item simply stays without a price.
  } finally {
    pricing.delete(itemId);
    pricingChanged();
  }
}

/** Price everything on the list that still has no price. */
export function autoPriceMissing(items: Item[]) {
  for (const i of items) if (!i.checked && i.price == null) void autoPrice(i);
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

/** A price someone read off a shelf or a receipt. Leaving the field without typing says nothing. */
export function typePrice(item: Item, price: number | undefined, touched: boolean) {
  if (touched) void db.patch('items', item.id, { price, typed: price !== undefined });
}

/** The price of something just scanned, in a store that doesn't say. The next scan there knows it. */
export function priceScanned(item: Item, info: ScanInfo, price: number, store: StoreId) {
  void db.patch('items', item.id, { price, priceStore: store, typed: true });
  rememberProduct(info.ean, { name: info.name ?? item.name, brand: info.brand, image: info.image, category: item.category }, { store, price });
}

/** Attach a catalog product (and its price) to a list item. */
export function linkProduct(item: Item, hit: PriceHit) {
  void db.patch('items', item.id, {
    ean: hit.ean,
    productName: hit.name,
    image: hit.image,
    price: hit.price,
    priceStore: hit.store,
    typed: false,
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
  /** That price is what it cost there last time, not today's. */
  remembered?: boolean;
  categoryPath?: string;
}

export type ScanOutcome =
  | { kind: 'checked'; item: Item; info: ScanInfo }
  | { kind: 'already'; item: Item; info: ScanInfo }
  | { kind: 'choose'; info: ScanInfo; candidates: Item[]; others: Item[] }
  /** Wasn't on the list, so it went straight into the cart. `ask` is the question it skipped, for Undo. */
  | { kind: 'added'; item: Item; info: ScanInfo; ask: Extract<ScanOutcome, { kind: 'choose' }> };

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
    if (LIVE_STORES.some((s) => s.id === store)) hit = await lookupEan(store, ean).catch(() => null);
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
    remembered: !hit?.price && known?.prices?.[store] !== undefined,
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
    ...(info.price ? { price: info.price, priceStore: store, typed: false } : {}),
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
  const items = cart.map((i) => toTripItem(i, opts.store));
  const sum = Math.round(items.reduce((s, i) => s + i.price * i.qty, 0) * 100) / 100;
  const trip: Trip = { id: newId(), date: opts.date, store: opts.store, items, total: opts.receiptTotal ?? sum, by: me(), route: routeOf(cart) };
  void db.set('trips', trip);
  for (const i of cart) {
    // What was paid becomes the remembered price for this store. Another store's price doesn't.
    if (i.ean && i.price && !isBorrowed(i, opts.store)) {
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
    addItem(i.name, { qty: i.qty, category: i.category, ean: i.ean, productName: i.productName, ...(i.guess ? {} : { price: i.price, priceStore: trip.store }) });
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
