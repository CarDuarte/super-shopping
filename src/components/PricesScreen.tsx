import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, Check, ExternalLink, Plus, Scale, Search, Trophy, X } from 'lucide-react';
import { addFromHit, addItem, bestKnownPrice, linkProduct } from '../lib/actions';
import { LIVE_STORES, SEARCH_STORES, STORES, storeDef } from '../lib/catalog';
import { db, useCollection } from '../lib/db';
import { dateShort, money } from '../lib/format';
import { useL } from '../lib/i18n';
import { matchScore, normalize, parseSize } from '../lib/match';
import { compareFromMemory, memoryOf, priceBook, type OwnComparison } from '../lib/memory';
import { usePrefs } from '../lib/prefs';
import { compareBasket, groupByProduct, livePricesAvailable, searchAll, type BasketComparison, type StoreResult } from '../lib/prices';
import type { PriceHit, StoreId } from '../lib/types';
import { AisleIcon } from './art';
import { Empty, Header, Sheet, StoreDot, toast } from './ui';

function unitPrice(hit: PriceHit): string | null {
  const size = parseSize(hit.name);
  if (!size || size.unit === 'un' || size.amount <= 0) return null;
  // PriceSmart sells multi-packs: "12 Unidades / 946 ml" is twelve of that size.
  const pack = Number(hit.name.match(/(\d+)\s*unidades?\s*\//i)?.[1]) || 1;
  return `${money(hit.price / (size.amount * pack))}/${size.unit}`;
}

/** Search box plus results. Used on the Prices tab (to add to the list) and when linking a price to an item. */
export function PriceSearch(props: { initialQuery?: string; onPick: (hit: PriceHit) => void; pickLabel: string; quick?: string[]; /** Shown until something is searched. */ idle?: ReactNode }) {
  const L = useL();
  const prefs = usePrefs();
  const products = useCollection('products');
  const [query, setQuery] = useState(props.initialQuery ?? '');
  const [searched, setSearched] = useState('');
  const [results, setResults] = useState<StoreResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<StoreId | 'all'>('all');
  const [sort, setSort] = useState<'relevance' | 'price'>('relevance');
  const live = livePricesAvailable();
  const run = useRef(0);

  const search = async (q = query) => {
    const text = q.trim();
    if (text.length < 2) return;
    setQuery(text);
    setSearched(text);
    if (!live) return;
    const id = ++run.current;
    setLoading(true);
    const r = await searchAll(text);
    if (id !== run.current) return;
    setResults(r);
    setLoading(false);
  };

  useEffect(() => {
    if (props.initialQuery) void search(props.initialQuery);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const grouped = useMemo(() => (results ? groupByProduct(results) : null), [results]);
  const rest = useMemo(() => {
    if (!grouped) return [];
    const list = grouped.single.filter((h) => filter === 'all' || h.store === filter);
    return sort === 'price' ? [...list].sort((a, b) => a.price - b.price) : list;
  }, [grouped, filter, sort]);
  const compared = grouped?.compared.filter((c) => filter === 'all' || c.offers.some((o) => o.store === filter)) ?? [];
  const failed = results?.filter((r) => r.error) ?? [];

  // Prices this household has already seen: from scans, linked products and finished trips.
  const remembered = useMemo(() => {
    if (!searched) return [];
    return products
      .map((p) => ({ p, s: matchScore(searched, p.name + ' ' + (p.alias ?? '')) }))
      .filter((x) => x.s >= 0.99 && x.p.prices && Object.keys(x.p.prices).length)
      .slice(0, 6)
      .map((x) => x.p);
  }, [products, searched]);

  const clear = () => { run.current++; setQuery(''); setSearched(''); setResults(null); setLoading(false); };

  return (
    <div className="price-search">
      <form className="add-bar" onSubmit={(e) => { e.preventDefault(); void search(); (document.activeElement as HTMLElement)?.blur(); }}>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={L('Buscar producto… ej. leche entera', 'Search a product… e.g. whole milk')} aria-label={L('Buscar producto', 'Search a product')} enterKeyHint="search" />
        {searched && query.trim() === searched
          ? <button className="btn btn-outline btn-square" type="button" onClick={clear} aria-label={L('Borrar la búsqueda', 'Clear the search')}><X size={22} /></button>
          : <button className="btn btn-primary btn-square" type="submit" aria-label={L('Buscar', 'Search')} disabled={query.trim().length < 2}><Search size={20} /></button>}
      </form>

      {!searched && props.quick && props.quick.length > 0 && (
        <div className="chips chips-scroll">
          {props.quick.map((q) => <button className="chip" key={q} onClick={() => void search(q)}><Search size={14} /> {q}</button>)}
        </div>
      )}

      {!searched && props.idle}

      {!live && (
        <div className="notice">
          {L('Los precios en vivo de La Colonia, Walmart, Paiz y PriceSmart se consultan desde la app de Android. Aquí ves los precios que ya se han guardado en su lista compartida.',
            'Live prices from La Colonia, Walmart, Paiz and PriceSmart are fetched by the Android app. Here you see the prices already saved in your shared list.')}
        </div>
      )}

      {remembered.length > 0 && (
        <>
          <div className="section-label">{L('Precios que ya conoces', 'Prices you already know')}</div>
          <div className="card list">
            {remembered.map((p) => {
              const best = bestKnownPrice(p, prefs.store)!;
              return (
                <div className="row" key={p.id}>
                  {p.image ? <img className="thumb" src={p.image} alt="" loading="lazy" /> : <div className="thumb" />}
                  <div className="row-main">
                    <div className="row-name">{p.name}</div>
                    <div className="row-meta wrap">
                      {STORES.filter((s) => p.prices?.[s.id]).map((s) => (
                        <span key={s.id} className="nowrap"><StoreDot store={s.id} size={18} /> {money(p.prices![s.id]!.price)} <i>({dateShort(p.prices![s.id]!.at)})</i></span>
                      ))}
                    </div>
                  </div>
                  <button className="btn btn-outline btn-sm" onClick={() => props.onPick({ store: best.store, name: p.name, brand: p.brand, ean: p.id, price: best.price, image: p.image })}>{props.pickLabel}</button>
                </div>
              );
            })}
          </div>
        </>
      )}

      {loading && <div className="loading">{L('Consultando las tiendas…', 'Asking the stores…')}</div>}

      {live && results && !loading && (
        <>
          {failed.length > 0 && (
            <div className="notice warn"><AlertTriangle size={16} /> {L('Sin respuesta de', 'No answer from')} {failed.map((f) => storeDef(f.store).name).join(', ')}</div>
          )}
          <div className="filter-row">
            <div className="chips chips-scroll">
              <button className={'chip' + (filter === 'all' ? ' chip-on' : '')} onClick={() => setFilter('all')}>{L('Todas', 'All')}</button>
              {SEARCH_STORES.map((s) => (
                <button key={s.id} className={'chip' + (filter === s.id ? ' chip-on' : '')} onClick={() => setFilter(s.id)}>
                  <StoreDot store={s.id} size={18} /> {s.name} <span className="hint">{results.find((r) => r.store === s.id)?.hits.length ?? 0}</span>
                </button>
              ))}
            </div>
            <button className="link" onClick={() => setSort(sort === 'price' ? 'relevance' : 'price')}>
              {sort === 'price' ? L('↑ Precio', '↑ Price') : L('Relevancia', 'Relevance')}
            </button>
          </div>

          {compared.length > 0 && (
            <>
              <div className="section-label"><Scale size={14} /> {L('El mismo producto en varias tiendas', 'The same product at several stores')}</div>
              {compared.map((c) => (
                <div className="card compare" key={c.ean}>
                  <div className="compare-head">
                    {c.image && <img className="thumb" src={c.image} alt="" loading="lazy" />}
                    <div className="grow">
                      <div className="row-name">{c.name}</div>
                      <div className="hint">{c.brand}{c.spread > 0 ? ` · ${L('ahorras', 'save')} ${money(c.spread)}` : ''}</div>
                    </div>
                  </div>
                  {c.offers.map((o, idx) => (
                    <div className="offer" key={o.store}>
                      <StoreDot store={o.store} />
                      <span className="grow offer-name">
                        <span className="nowrap">{storeDef(o.store).name}</span>
                        {idx === 0 && c.spread > 0 && <span className="badge good"><Trophy size={12} /> {L('más barato', 'cheapest')}</span>}
                      </span>
                      <b>{money(o.price)}</b>
                      <button className="btn btn-outline btn-sm" onClick={() => props.onPick(o)}>{props.pickLabel}</button>
                    </div>
                  ))}
                </div>
              ))}
            </>
          )}

          {rest.length > 0 && (
            <>
              <div className="section-label">{compared.length ? L('Más resultados', 'More results') : L('Resultados', 'Results')}</div>
              <div className="card list">
                {rest.map((h, i) => (
                  <div className="row" key={h.store + (h.ean ?? h.name) + i}>
                    {h.image ? <img className="thumb" src={h.image} alt="" loading="lazy" /> : <div className="thumb" />}
                    <div className="row-main">
                      <div className="row-name small">{h.name}</div>
                      <div className="row-meta wrap">
                        <span className="nowrap"><StoreDot store={h.store} size={18} /> {storeDef(h.store).name}</span>
                        {h.brand && <span>{h.brand}</span>}
                        {unitPrice(h) && <span className="nowrap">{unitPrice(h)}</span>}
                        {h.link && <a href={h.link} target="_blank" rel="noreferrer" aria-label={L('Ver en la tienda', 'View at the store')} onClick={(e) => e.stopPropagation()}><ExternalLink size={13} /></a>}
                      </div>
                    </div>
                    <div className="price-col">
                      <b>{money(h.price)}</b>
                      {h.listPrice && <s>{money(h.listPrice)}</s>}
                    </div>
                    <button className="btn btn-outline btn-sm" onClick={() => props.onPick(h)}>{props.pickLabel}</button>
                  </div>
                ))}
              </div>
            </>
          )}

          {compared.length === 0 && rest.length === 0 && (
            <Empty art={<Search size={44} />} title={L('Sin resultados', 'No results')}>{L('Prueba con otra palabra o una marca.', 'Try another word or a brand.')}</Empty>
          )}
        </>
      )}

      {!live && searched && remembered.length === 0 && (
        <Empty art={<Search size={44} />} title={L('Aún no hay precios guardados para eso', 'No saved prices for that yet')} />
      )}
    </div>
  );
}

export function PricesScreen() {
  const L = useL();
  const items = useCollection('items');
  const trips = useCollection('trips');
  const [basket, setBasket] = useState(false);
  const [now] = useState(Date.now);
  const live = livePricesAvailable();
  const open = items.filter((i) => !i.checked);
  const memory = memoryOf(trips);
  const own = compareFromMemory(memory, open, now);
  const book = useMemo(() => priceBook(memory, now, 12), [memory, now]);
  const listed = new Set(items.map((i) => normalize(i.name)));
  return (
    <>
      <Header title={L('Precios', 'Prices')} />
      <div className="screen">
        <PriceSearch
          pickLabel={L('+ Lista', '+ List')}
          quick={open.slice(0, 6).map((i) => i.name)}
          onPick={(hit) => { addFromHit(hit); toast(L('Agregado a la lista', 'Added to the list'), { tone: 'ok' }); }}
          idle={
            <>
              {live && open.length > 0 && (
                <button className="card cta" onClick={() => setBasket(true)}>
                  <Scale size={26} />
                  <div className="grow">
                    <b>{L('¿Dónde me sale más barata la lista?', 'Where is my list cheapest?')}</b>
                    <div className="hint">{L(`Compara los ${open.length} productos con los precios de hoy en La Colonia, Walmart y Paiz`, `Compare the ${open.length} items with today's prices at La Colonia, Walmart and Paiz`)}</div>
                  </div>
                </button>
              )}
              {own && <OwnBasket own={own} />}
              {book.length > 0 && (
                <section className="card">
                  <h2>{L('Tus precios', 'Your prices')}</h2>
                  <p className="sub">{L('Lo que más compras y dónde te ha salido más barato últimamente.', "What you buy most and where it's been cheapest lately.")}</p>
                  <div className="book">
                    {book.map((b) => (
                      <div className="book-row" key={b.name}>
                        <AisleIcon id={b.category} size={2.4} />
                        <div className="grow">
                          <div className="row-name">{b.name}</div>
                          <div className="book-prices">
                            {b.stores.slice(0, 3).map((p, i) => (
                              <span key={p.store} className={i === 0 && b.stores.length > 1 && p.price < b.stores[1].price ? 'best' : ''}><StoreDot store={p.store} size={18} /> {p.price.toFixed(2)}</span>
                            ))}
                          </div>
                        </div>
                        {listed.has(normalize(b.name))
                          ? <span className="on-list" role="img" aria-label={L('En la lista', 'On the list')}><Check size={20} strokeWidth={3} /></span>
                          : <button className="icon-btn add" onClick={() => { addItem(b.name); toast(L(`${b.name}: en la lista`, `${b.name}: on the list`), { tone: 'ok' }); }} aria-label={L(`Agregar ${b.name}`, `Add ${b.name}`)}><Plus size={22} /></button>}
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          }
        />
        <p className="footnote">
          {L('Precios del catálogo en línea de cada tienda; en el pasillo pueden variar. PriceSmart no publica códigos de barras, así que sus productos aparecen en la búsqueda pero no se emparejan con los de las otras tiendas. SuperCoop no publica precios: la app los aprende de tus compras y escaneos ahí.',
            "Prices come from each store's online catalog; shelf prices can differ. PriceSmart doesn't publish barcodes, so its products show up in searches but aren't matched with the other stores'. SuperCoop publishes no prices: the app learns them from your trips and scans there.")}
        </p>
        {basket && <BasketSheet onClose={() => setBasket(false)} />}
      </div>
    </>
  );
}

/** The list at each store, at the prices this household last paid. Needs no signal and no catalog. */
function OwnBasket({ own }: { own: OwnComparison }) {
  const L = useL();
  const [best] = own.totals;
  const worst = own.totals[own.totals.length - 1];
  const saved = worst.total - best.total;
  const even = saved < worst.total * 0.01;
  return (
    <section className="card">
      <h2><Trophy size={18} /> {even ? L('Tu lista sale casi igual en todas', 'Your list costs about the same everywhere') : L(`Tu lista sale mejor en ${storeDef(best.store).name}`, `Your list is cheapest at ${storeDef(best.store).name}`)}</h2>
      <p className="sub">
        {even ? '' : L(`${money(saved, 0)} menos que en ${storeDef(worst.store).name}. `, `${money(saved, 0)} less than at ${storeDef(worst.store).name}. `)}
        {L(`Según lo último que pagaste por ${own.compared} de los ${own.listed} productos de la lista.`, `Going by what you last paid for ${own.compared} of the ${own.listed} items on the list.`)}
      </p>
      <div className="hbars">
        {own.totals.map((t) => (
          <div className="hbar" key={t.store}>
            <div className="hbar-label"><StoreDot store={t.store} size={20} /> {storeDef(t.store).name}</div>
            <div className="hbar-track"><div className="hbar-fill" style={{ width: (t.total / worst.total) * 100 + '%' }} /></div>
            <div className="hbar-value">{money(t.total, 0)}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

function BasketSheet({ onClose }: { onClose: () => void }) {
  const L = useL();
  const items = useCollection('items');
  const [data, setData] = useState<BasketComparison | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const open = items.filter((i) => !i.checked).map((i) => ({ id: i.id, name: i.name, qty: i.qty, ean: i.ean }));
    setProgress({ done: 0, total: open.length });
    compareBasket(open, (done, total) => alive && setProgress({ done, total }))
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(String(e)));
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const ranked = data ? [...data.totals].filter((t) => t.found > 0).sort((a, b) => a.comparableTotal - b.comparableTotal || b.found - a.found) : [];
  const approx = data ? data.lines.filter((l) => !l.exact && Object.keys(l.picks).length > 0).length : 0;
  const max = Math.max(1, ...ranked.map((t) => t.comparableTotal));
  const best = ranked[0];
  const worst = ranked[ranked.length - 1];

  const apply = (store: StoreId) => {
    if (!data) return;
    let n = 0;
    for (const line of data.lines) {
      const hit = line.picks[store];
      const item = items.find((i) => i.id === line.itemId);
      if (!hit || !item) continue;
      // Only tie the item to a barcode when the match is certain; otherwise just take the price.
      if (line.exact) linkProduct(item, hit);
      else void db.patch('items', item.id, { price: hit.price, priceStore: hit.store, typed: false });
      n++;
    }
    toast(L(`${n} precios de ${storeDef(store).name} aplicados a la lista`, `${n} ${storeDef(store).name} prices applied to the list`), { tone: 'ok' });
    onClose();
  };

  return (
    <Sheet title={L('Comparar mi lista', 'Compare my list')} onClose={onClose} full>
      {!data && !error && (
        <div className="loading">
          {L('Consultando precios…', 'Fetching prices…')} {progress.done}/{progress.total}
          <div className="meter"><div className="meter-fill" style={{ width: (progress.total ? (progress.done / progress.total) * 100 : 0) + '%' }} /></div>
        </div>
      )}
      {error && <div className="notice warn"><AlertTriangle size={16} /> {error}</div>}
      {data && ranked.length === 0 && <Empty art={<Search size={44} />} title={L('No encontré estos productos en línea', "Couldn't find these items online")} />}
      {data && ranked.length > 0 && (
        <>
          {data.comparableCount > 0 ? (
            <>
              <p className="lead">
                {best && worst && worst.comparableTotal > best.comparableTotal
                  ? L(`${storeDef(best.store).name} sale ${money(worst.comparableTotal - best.comparableTotal)} más barato que ${storeDef(worst.store).name} en los ${data.comparableCount} productos idénticos que venden las tres.`,
                      `${storeDef(best.store).name} comes out ${money(worst.comparableTotal - best.comparableTotal)} cheaper than ${storeDef(worst.store).name} on the ${data.comparableCount} identical products all three sell.`)
                  : L(`Las tiendas salen igual en los ${data.comparableCount} productos idénticos que venden las tres.`, `The stores come out even on the ${data.comparableCount} identical products all three sell.`)}
              </p>
              <div className="hbars">
                {ranked.map((t, idx) => (
                  <div className="hbar" key={t.store}>
                    <div className="hbar-label"><StoreDot store={t.store} size={18} /> {storeDef(t.store).name} {idx === 0 && ranked.length > 1 && worst.comparableTotal > best.comparableTotal && <span className="badge good"><Trophy size={12} /> {L('más barato', 'cheapest')}</span>}</div>
                    <div className="hbar-track"><div className="hbar-fill" style={{ width: (t.comparableTotal / max) * 100 + '%' }} /></div>
                    <div className="hbar-value">{money(t.comparableTotal)}</div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="notice">{L('No encontré ningún producto idéntico en las tres tiendas, así que no hay un total comparable. Abajo están los precios más parecidos de cada una.', "I couldn't find an identical product at all three stores, so there is no like-for-like total. Each store's closest prices are below.")}</div>
          )}

          <div className="section-label">{L('Producto por producto', 'Item by item')}</div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{L('Producto', 'Item')}</th>
                  {LIVE_STORES.map((s) => <th key={s.id} className="num"><StoreDot store={s.id} size={18} /></th>)}
                </tr>
              </thead>
              <tbody>
                {data.lines.map((l) => {
                  const prices = LIVE_STORES.map((s) => l.picks[s.id]?.price);
                  const low = Math.min(...prices.filter((p): p is number => p != null));
                  const distinct = l.exact && new Set(prices.filter((p) => p != null)).size > 1;
                  return (
                    <tr key={l.itemId} className={l.exact ? '' : 'approx'}>
                      <td>{l.name}{l.qty > 1 ? ` ×${l.qty}` : ''}</td>
                      {LIVE_STORES.map((s, i) => (
                        <td key={s.id} className={'num' + (distinct && prices[i] === low ? ' best' : '')} onClick={() => l.picks[s.id] && toast(`${storeDef(s.id).name}: ${l.picks[s.id]!.name}`, { ms: 3500 })}>
                          {prices[i] != null ? (l.exact ? '' : '≈ ') + (prices[i]! * l.qty).toFixed(2) : '—'}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td>{L('Encontrados', 'Found')}</td>
                  {LIVE_STORES.map((s) => <td key={s.id} className="num">{data.totals.find((t) => t.store === s.id)!.found}/{data.lines.length}</td>)}
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="footnote">
            {L('Toca un precio para ver qué producto es.', 'Tap a price to see which product it is.')}
            {approx > 0 && ' ' + L(`Las ${approx} filas con ≈ son el producto más parecido de cada tienda (puede ser otra marca o tamaño) y no entran en el total.`, `The ${approx} rows marked ≈ show each store's closest product (maybe another brand or size) and are left out of the total.`)}
          </p>
          <div className="section-label">{L('Usar los precios de', 'Use the prices from')}</div>
          <div className="btn-row">
            {ranked.map((t) => <button key={t.store} className="btn btn-outline grow" onClick={() => apply(t.store)}><StoreDot store={t.store} size={18} /> {storeDef(t.store).name}</button>)}
          </div>
        </>
      )}
    </Sheet>
  );
}
