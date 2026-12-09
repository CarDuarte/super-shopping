import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { LIVE_STORES, SEARCH_STORES, storeDef } from './catalog';
import { cleanEan, matchScore, sameEan } from './match';
import type { PriceHit, StoreId } from './types';

/**
 * Live prices from the stores' own online catalogs (La Colonia, Walmart and Paiz all run on the
 * same shop platform, so one reader covers the three). PriceSmart's site has its own product
 * search: it gives names and prices but no barcodes, so it can be searched but a scan can't be
 * looked up there, and its products can't be matched one-to-one with the other stores'.
 *
 * Browsers block these cross-site calls, so live lookups run in the Android app (native HTTP)
 * and on the dev server (proxy). The web version on an iPhone uses remembered prices instead.
 */

export function livePricesAvailable(): boolean {
  return Capacitor.isNativePlatform() || import.meta.env.DEV;
}

const memo = new Map<string, { at: number; data: unknown }>();
const TTL = 10 * 60 * 1000;

async function getJson(store: StoreId, path: string, body?: unknown): Promise<any> {
  const key = store + path + (body ? JSON.stringify(body) : '');
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.data;
  const host = storeDef(store).host;
  if (!host) throw new Error('no catalog');
  let data: unknown;
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.request({
      method: body ? 'POST' : 'GET',
      url: host + path,
      headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { data: body } : {}),
      connectTimeout: 12000,
      readTimeout: 12000,
    });
    if (res.status >= 400) throw new Error(`HTTP ${res.status}`);
    data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
  } else if (import.meta.env.DEV) {
    const res = await fetch(`/__px/${store}${path}`, {
      signal: AbortSignal.timeout(15000),
      ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    data = await res.json();
  } else {
    throw new Error('live prices need the Android app');
  }
  memo.set(key, { at: Date.now(), data });
  return data;
}

function toHit(store: StoreId, p: any): PriceHit | null {
  const host = storeDef(store).host!;
  // A product can have several sizes; take the cheapest one that has a price.
  let best: PriceHit | null = null;
  for (const sku of p.items ?? []) {
    const offer = sku.sellers?.find((s: any) => s.sellerDefault)?.commertialOffer ?? sku.sellers?.[0]?.commertialOffer;
    const price = Number(offer?.Price);
    if (!price || price <= 0) continue;
    if (best && best.price <= price) continue;
    const list = Number(offer?.ListPrice);
    best = {
      store,
      name: String(sku.nameComplete || p.productName || '').trim(),
      brand: p.brand || undefined,
      ean: sku.ean ? cleanEan(String(sku.ean)) : undefined,
      price,
      listPrice: list > price ? list : undefined,
      image: sku.images?.[0]?.imageUrl?.replace(/^http:/, 'https:'),
      link: p.linkText ? `${host}/${p.linkText}/p` : undefined,
      categoryPath: p.categories?.[0],
    };
  }
  if (best && p.productName) best.name = String(p.productName).trim();
  return best;
}

// PriceSmart's website search (the same request its own search box makes), for the Honduras clubs.
const PS_FIELDS = 'pid,title,thumb_image,brand,slug,currency,fractionDigits,original_price_without_saving_HN,availability_HN,price_HN';

async function searchPriceSmart(query: string, count: number): Promise<PriceHit[]> {
  const host = storeDef('pricesmart').host!;
  const text = query.trim();
  const data = await getJson('pricesmart', '/api/br_discovery/getProductsByKeyword', [{
    url: `${host}/es-hn/busqueda?q=${encodeURIComponent(text)}`,
    start: 0,
    q: text,
    fq: [],
    search_type: 'keyword',
    rows: count,
    account_id: '7024',
    auth_key: 'ev7libhybjg5h1d1',
    domain_key: 'pricesmart_bloomreach_io_es',
    fl: PS_FIELDS,
    view_id: 'HN',
  }]);
  const hits: PriceHit[] = [];
  for (const d of data?.response?.docs ?? []) {
    // Prices arrive in the smallest unit (centavos).
    const div = 10 ** Number(d.fractionDigits ?? 2);
    const price = Number(d.price_HN) / div;
    if (!price || price <= 0 || String(d.availability_HN) === 'false') continue;
    const list = Number(d.original_price_without_saving_HN) / div;
    hits.push({
      store: 'pricesmart',
      name: String(d.title ?? '').replace(/\s+/g, ' ').trim(),
      brand: d.brand || undefined,
      price,
      listPrice: list > price ? list : undefined,
      image: d.thumb_image || undefined,
      link: d.slug && d.pid ? `${host}/es-hn/producto/${d.slug}/${d.pid}` : undefined,
    });
  }
  return hits;
}

/** Search one store's catalog. */
export async function searchStore(store: StoreId, query: string, count = 12): Promise<PriceHit[]> {
  if (store === 'pricesmart') return searchPriceSmart(query, count);
  const q = encodeURIComponent(query.trim());
  const data = await getJson(store, `/api/io/_v/api/intelligent-search/product_search/?query=${q}&count=${count}&page=1&locale=es-HN`);
  return (data?.products ?? []).map((p: any) => toHit(store, p)).filter(Boolean) as PriceHit[];
}

/** Look a barcode up in one store. */
export async function lookupEan(store: StoreId, ean: string): Promise<PriceHit | null> {
  const code = cleanEan(ean);
  // Scanners report a UPC with or without its leading zero; stores file it either way.
  const variants = new Set([code]);
  if (code.length === 13 && code.startsWith('0')) variants.add(code.slice(1));
  if (code.length === 12) variants.add('0' + code);
  for (const v of variants) {
    const data = await getJson(store, `/api/catalog_system/pub/products/search?fq=alternateIds_Ean:${v}`);
    if (Array.isArray(data) && data.length) {
      const hit = toHit(store, data[0]);
      if (hit) return { ...hit, ean: hit.ean ?? code };
    }
  }
  return null;
}

export interface StoreResult {
  store: StoreId;
  hits: PriceHit[];
  error?: string;
}

/** Search every store with a live catalog at once. A store that fails doesn't sink the others. */
export async function searchAll(query: string, count = 12): Promise<StoreResult[]> {
  return Promise.all(
    SEARCH_STORES.map(async (s) => {
      try {
        return { store: s.id, hits: await searchStore(s.id, query, count) };
      } catch (err) {
        return { store: s.id, hits: [], error: err instanceof Error ? err.message : String(err) };
      }
    }),
  );
}

/** Look a barcode up everywhere, preferring the store you're standing in. */
export async function lookupEanAll(ean: string, first?: StoreId): Promise<PriceHit[]> {
  const order = [...LIVE_STORES].sort((a, b) => Number(b.id === first) - Number(a.id === first));
  const found = await Promise.all(order.map((s) => lookupEan(s.id, ean).catch(() => null)));
  return found.filter(Boolean) as PriceHit[];
}

export interface Comparison {
  ean: string;
  name: string;
  brand?: string;
  image?: string;
  offers: PriceHit[];
  /** Cheapest minus priciest, as a positive number of lempiras. */
  spread: number;
}

/** Group results that are the very same product (same barcode) so their prices sit side by side. */
export function groupByProduct(results: StoreResult[]): { compared: Comparison[]; single: PriceHit[] } {
  const groups: PriceHit[][] = [];
  const single: PriceHit[] = [];
  for (const r of results) {
    for (const h of r.hits) {
      const g = h.ean ? groups.find((x) => sameEan(x[0].ean, h.ean)) : undefined;
      if (g) {
        if (!g.some((x) => x.store === h.store)) g.push(h);
      } else if (h.ean) groups.push([h]);
      else single.push(h);
    }
  }
  const compared: Comparison[] = [];
  for (const g of groups) {
    if (g.length < 2) { single.push(g[0]); continue; }
    const offers = [...g].sort((a, b) => a.price - b.price);
    compared.push({
      ean: offers[0].ean!, name: offers[0].name, brand: offers[0].brand, image: offers[0].image, offers,
      spread: offers[offers.length - 1].price - offers[0].price,
    });
  }
  return { compared, single };
}

export interface BasketLine {
  itemId: string;
  name: string;
  qty: number;
  /** The product priced at each store, if one was found. */
  picks: Partial<Record<StoreId, PriceHit>>;
  /** True when every pick is the very same product (same barcode), so the prices are like for like. */
  exact: boolean;
}

export interface BasketComparison {
  lines: BasketLine[];
  /** Per store: how many lines it has a price for, and its total over the like-for-like lines. */
  totals: { store: StoreId; found: number; comparableTotal: number }[];
  /** Lines where all stores sell the identical product. Only these go into the totals. */
  comparableCount: number;
}

/** Among search results from several stores, find the one product most of them carry. */
function sharedProduct(perStore: { store: StoreId; hits: PriceHit[] }[]): Partial<Record<StoreId, PriceHit>> | null {
  const groups: { ean: string; picks: Partial<Record<StoreId, PriceHit>>; rank: number; n: number }[] = [];
  for (const { store, hits } of perStore) {
    hits.forEach((h, idx) => {
      if (!h.ean) return;
      let g = groups.find((x) => sameEan(x.ean, h.ean));
      if (!g) { g = { ean: h.ean, picks: {}, rank: 0, n: 0 }; groups.push(g); }
      if (g.picks[store]) return;
      g.picks[store] = h;
      g.rank += idx;
      g.n++;
    });
  }
  // Carried by the most stores first; then the one the stores themselves rank as most relevant.
  const best = groups.filter((g) => g.n >= 2).sort((x, y) => y.n - x.n || x.rank / x.n - y.rank / y.n)[0];
  return best ? best.picks : null;
}

/**
 * Price the whole list at every store. A line counts toward the totals only when all stores
 * sell the identical product (same barcode): comparing a 6-pack here with a single litre there
 * would say nothing. Other lines still show each store's closest match, marked as approximate.
 */
/** Price one list entry at every store with a live catalog. */
export async function priceLine(item: { id: string; name: string; qty: number; ean?: string }): Promise<BasketLine> {
    const line: BasketLine = { itemId: item.id, name: item.name, qty: item.qty, picks: {}, exact: false };
    let ean = item.ean;
    if (!ean) {
      const perStore = await Promise.all(
        LIVE_STORES.map(async (s) => ({
          store: s.id,
          // Keep only results that contain every word of the list entry.
          hits: (await searchStore(s.id, item.name, 16).catch(() => [])).filter((h) => matchScore(item.name, h.name) >= 0.99),
        })),
      );
      const shared = sharedProduct(perStore);
      if (shared) {
        line.picks = shared;
        ean = Object.values(shared)[0]!.ean;
      } else {
        for (const r of perStore) if (r.hits[0]) line.picks[r.store] = r.hits[0];
        return line;
      }
    }
    // A known barcode: ask each store that hasn't answered yet for exactly that product.
    await Promise.all(
      LIVE_STORES.filter((s) => !line.picks[s.id]).map(async (s) => {
        const hit = await lookupEan(s.id, ean!).catch(() => null);
        if (hit) line.picks[s.id] = hit;
      }),
    );
    line.exact = true;
    return line;
}

export async function compareBasket(
  items: { id: string; name: string; qty: number; ean?: string }[],
  onProgress?: (done: number, total: number) => void,
): Promise<BasketComparison> {
  const lines: BasketLine[] = [];
  let done = 0;
  const queue = [...items];
  const worker = async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      lines.push(await priceLine(item));
      onProgress?.(++done, items.length);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  lines.sort((a, b) => items.findIndex((i) => i.id === a.itemId) - items.findIndex((i) => i.id === b.itemId));
  const comparable = lines.filter((l) => l.exact && LIVE_STORES.every((s) => l.picks[s.id]));
  const totals = LIVE_STORES.map((s) => ({
    store: s.id,
    found: lines.filter((l) => l.picks[s.id]).length,
    comparableTotal: comparable.reduce((sum, l) => sum + l.picks[s.id]!.price * l.qty, 0),
  }));
  return { lines, totals, comparableCount: comparable.length };
}
