import { useMemo, useState } from 'react';
import { AlertTriangle, Check, Search, Sparkles, Trash2 } from 'lucide-react';
import { cartTotal, finishTrip, linkProduct, typePrice } from '../lib/actions';
import { CATEGORIES, STORES, storeDef } from '../lib/catalog';
import { db, useCollection } from '../lib/db';
import { dateShort, fromDateInput, money, toDateInput } from '../lib/format';
import { useL } from '../lib/i18n';
import { budgetStatus, suggestTripBudget } from '../lib/insights';
import { isBorrowed, judgePrice, memoryOf, pricesByStore } from '../lib/memory';
import { setPrefs, usePrefs } from '../lib/prefs';
import { aisleOrder } from '../lib/route';
import type { CategoryId, Item, Trip } from '../lib/types';
import { AisleIcon } from './art';
import { PriceLine } from './charts';
import { PriceSearch } from './PricesScreen';
import { PriceInput, PriceNote, Qty, Sheet, StoreChips, StoreDot, toast } from './ui';

const DAY = 86400000;

export function ItemSheet({ item, onClose }: { item: Item; onClose: () => void }) {
  const L = useL();
  const trips = useCollection('trips');
  const [picking, setPicking] = useState(false);
  const patch = (data: Partial<Item>) => void db.patch('items', item.id, data);
  const known = memoryOf(trips).find(item);
  const stores = known ? pricesByStore(known.paid, Date.now()) : [];
  return (
    <Sheet title={<><AisleIcon id={item.category} size={2} /> {item.name}</>} onClose={onClose}>
      <label className="field">
        <span>{L('Nombre', 'Name')}</span>
        <input defaultValue={item.name} onBlur={(e) => e.target.value.trim() && patch({ name: e.target.value.trim() })} />
      </label>
      <div className="field-row">
        <div className="field">
          <span>{L('Cantidad', 'Quantity')}</span>
          <Qty value={item.qty} onChange={(qty) => patch({ qty })} />
        </div>
        <label className="field grow">
          <span>{L('Precio por unidad', 'Price each')}</span>
          <PriceInput value={item.price} onCommit={(price, touched) => typePrice(item, price, touched)} className="price-wide" />
        </label>
      </div>
      <label className="field">
        <span>{L('Pasillo', 'Aisle')}</span>
        <select value={item.category} onChange={(e) => patch({ category: e.target.value as CategoryId })}>
          {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{L(c.es, c.en)}</option>)}
        </select>
      </label>
      <label className="field">
        <span>{L('Nota', 'Note')}</span>
        <input defaultValue={item.note ?? ''} placeholder={L('Marca, tamaño, “maduros”…', 'Brand, size, “ripe ones”…')} onBlur={(e) => patch({ note: e.target.value.trim() })} />
      </label>

      {known && stores.length > 0 && (
        <section className="card paid">
          <h2>{L('Lo que has pagado', "What you've paid")}</h2>
          <PriceLine paid={known.paid} />
          {stores.map((p) => (
            <button key={p.store} className="offer" onClick={() => patch({ price: p.price, priceStore: p.store, typed: false })} aria-label={L(`Usar ${money(p.price)} de ${storeDef(p.store).name}`, `Use ${money(p.price)} from ${storeDef(p.store).name}`)}>
              <StoreDot store={p.store} />
              <span className="grow">{storeDef(p.store).name} <span className="hint">{dateShort(p.at)}</span></span>
              <b>{money(p.price)}</b>
            </button>
          ))}
        </section>
      )}

      {item.productName && (
        <div className="linked">
          {item.image && <img src={item.image} alt="" loading="lazy" />}
          <div>
            <div className="label">{L('Producto vinculado', 'Linked product')}</div>
            <div>{item.productName}</div>
            {item.price != null && item.priceStore && <div className="hint"><StoreDot store={item.priceStore} size={18} /> {money(item.price)}</div>}
          </div>
        </div>
      )}

      <button className="btn btn-outline wide" onClick={() => setPicking(true)}>
        <Search size={18} /> {L('Buscar precio en tiendas', 'Look up store prices')}
      </button>
      <div className="sheet-meta">
        {L('Agregado por', 'Added by')} {item.addedBy} · {dateShort(item.createdAt)}
      </div>
      <button className="btn btn-danger-text wide" onClick={() => { void db.remove('items', item.id); onClose(); toast(L('Eliminado', 'Removed'), { action: { label: L('Deshacer', 'Undo'), run: () => void db.set('items', item) } }); }}>
        <Trash2 size={18} /> {L('Quitar de la lista', 'Remove from list')}
      </button>

      {picking && (
        <Sheet title={L('Elige el producto', 'Pick the product')} onClose={() => setPicking(false)} full>
          <PriceSearch
            initialQuery={item.name}
            pickLabel={L('Usar', 'Use')}
            onPick={(hit) => { linkProduct(item, hit); setPicking(false); toast(L('Precio vinculado', 'Price linked'), { tone: 'ok' }); }}
          />
        </Sheet>
      )}
    </Sheet>
  );
}

/** Where the shopping is, with what the app knows about each store. */
export function StoreSheet({ onClose }: { onClose: () => void }) {
  const L = useL();
  const prefs = usePrefs();
  const trips = useCollection('trips');
  const { order, learnedFrom } = useMemo(() => aisleOrder(trips, prefs.store), [trips, prefs.store]);
  const seen = new Set(trips.filter((t) => t.store === prefs.store).flatMap((t) => t.route ?? []));
  const name = prefs.store === 'other' ? L('esta tienda', 'this store') : storeDef(prefs.store).name;
  return (
    <Sheet title={L('¿Dónde estás comprando?', 'Where are you shopping?')} onClose={onClose}>
      <div className="card list" role="radiogroup">
        {STORES.map((s) => {
          const there = trips.filter((t) => t.store === s.id);
          const last = Math.max(...there.map((t) => t.date));
          const on = prefs.store === s.id;
          return (
            <button key={s.id} className="row row-btn" role="radio" aria-checked={on} onClick={() => { setPrefs({ store: s.id }); onClose(); }}>
              <StoreDot store={s.id} size={34} />
              <span className="row-main">
                <span className="row-name">{s.id === 'other' ? L('Otra tienda', 'Another store') : s.name}</span>
                <span className="row-meta">{there.length
                  ? L(`${there.length} ${there.length === 1 ? 'compra' : 'compras'} · la última el ${dateShort(last)}`, `${there.length} ${there.length === 1 ? 'trip' : 'trips'} · last on ${dateShort(last)}`)
                  : s.host || s.id === 'other' ? L('Sin compras todavía', 'No trips yet')
                  : L('Sin precios en línea: aprende de tus compras', 'No prices online: it learns from your trips')}</span>
              </span>
              {on && <Check size={22} strokeWidth={3} className="on-mark" />}
            </button>
          );
        })}
      </div>
      <section className="card">
        <h2><Sparkles size={16} /> {L(`Tu recorrido en ${name}`, `Your route through ${name}`)}</h2>
        {learnedFrom > 0 ? (
          <>
            <ol className="route">{order.filter((id) => seen.has(id)).map((id) => <li key={id}><AisleIcon id={id} size={2.4} /></li>)}</ol>
            <p className="sub">{L(`Aprendido de cómo fuiste marcando las cosas en ${learnedFrom} compras. La lista sigue este orden.`, `Learned from the order you checked things off on ${learnedFrom} trips. The list follows it.`)}</p>
          </>
        ) : (
          <p className="sub">{L('Marca las cosas mientras las vas echando al carrito. Después de dos compras, la lista se ordena sola como recorres la tienda.', 'Check things off as they go into the cart. After two trips the list sorts itself the way you walk the store.')}</p>
        )}
      </section>
    </Sheet>
  );
}

/** Today's budget, with amounts worth choosing instead of a blank to fill in. */
export function BudgetSheet({ onClose }: { onClose: () => void }) {
  const L = useL();
  const prefs = usePrefs();
  const trips = useCollection('trips');
  const settings = useCollection('meta').find((m) => m.id === 'settings');
  const now = Date.now();
  const share = settings?.monthlyBudget ? suggestTripBudget(trips, settings.monthlyBudget, now) : null;
  const here = trips.filter((t) => t.store === prefs.store && now - t.date < 120 * DAY);
  const usual = here.length >= 2 ? Math.round(here.reduce((s, t) => s + t.total, 0) / here.length / 50) * 50 : 0;
  const choose = (amount: number) => { setPrefs({ tripBudget: amount }); onClose(); };
  return (
    <Sheet title={L('Presupuesto de hoy', "Today's budget")} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); onClose(); }}>
        <PriceInput live value={prefs.tripBudget || undefined} placeholder="1500" className="price-wide price-hero" onCommit={(v) => setPrefs({ tripBudget: v ?? 0 })} ariaLabel={L('Presupuesto de hoy', "Today's budget")} />
      </form>
      {share && (
        <button className="row row-btn choice" onClick={() => choose(share.amount)}>
          <span className="row-main"><span className="row-name">{money(share.amount, 0)}</span><span className="row-meta wrap">{share.tripsLeft === 1
            ? L('Lo que te queda del presupuesto del mes', "What's left of this month's budget")
            : L(`Para que el presupuesto alcance: quedan unas ${share.tripsLeft} compras este mes`, `So the budget lasts: about ${share.tripsLeft} trips left this month`)}</span></span>
        </button>
      )}
      {usual > 0 && (
        <button className="row row-btn choice" onClick={() => choose(usual)}>
          <span className="row-main"><span className="row-name">{money(usual, 0)}</span><span className="row-meta wrap">{L(`Lo que gastas por compra en ${storeDef(prefs.store).name}`, `What you usually spend per trip at ${storeDef(prefs.store).name}`)}</span></span>
        </button>
      )}
      <button className="btn btn-primary wide" onClick={onClose}>{L('Listo', 'Done')}</button>
      {prefs.tripBudget > 0 && <button className="btn btn-danger-text wide" onClick={() => choose(0)}>{L('Quitar el presupuesto de hoy', "Remove today's budget")}</button>}
    </Sheet>
  );
}

export function CheckoutSheet({ onClose, onSaved }: { onClose: () => void; onSaved: (trip: Trip, budget: number) => void }) {
  const L = useL();
  const prefs = usePrefs();
  const items = useCollection('items');
  const trips = useCollection('trips');
  const settings = useCollection('meta').find((m) => m.id === 'settings');
  const cart = items.filter((i) => i.checked);
  const [store, setStore] = useState(prefs.store);
  const [date, setDate] = useState(Date.now());
  const [receipt, setReceipt] = useState<number | undefined>();
  const sum = cartTotal(items);
  const missing = cart.filter((i) => !i.price).length;
  const borrowed = cart.filter((i) => isBorrowed(i, store)).length;
  const here = store === 'other' ? L('esta tienda', 'this store') : storeDef(store).name;
  const total = receipt ?? sum;
  const memory = memoryOf(trips);
  const month = settings?.monthlyBudget ? budgetStatus(trips, settings.monthlyBudget, Date.now()) : null;

  const save = () => {
    const trip = finishTrip({ store, date, receiptTotal: receipt });
    if (!trip) return;
    // Today's budget ends with today's trip; its receipt still gets to talk about it.
    setPrefs({ tripBudget: 0 });
    onSaved(trip, prefs.tripBudget);
  };

  return (
    <Sheet
      title={L('Terminar compra', 'Finish trip')}
      onClose={onClose}
      footer={
        <button className="btn btn-primary wide" onClick={save} disabled={!cart.length}>
          <Check size={20} /> {L('Guardar compra', 'Save trip')} · {money(total)}
        </button>
      }
    >
      <div className="section-label">{L('¿Dónde compraste?', 'Where did you shop?')}</div>
      <StoreChips value={store} onChange={setStore} otherLabel={L('Otro', 'Other')} />
      <label className="field">
        <span>{L('Fecha', 'Date')}</span>
        <input type="date" value={toDateInput(date)} max={toDateInput(Date.now())} onChange={(e) => e.target.value && setDate(fromDateInput(e.target.value, Date.now()))} />
      </label>

      <div className="section-label">{L(`${cart.length} productos`, `${cart.length} items`)}</div>
      <div className="card list">
        {cart.map((i) => {
          const from = isBorrowed(i, store) ? storeDef(i.priceStore!).name : null;
          const verdict = from ? null : judgePrice(memory, { ...i, priceStore: store }, store, Date.now());
          return (
            <div className="row" key={i.id}>
              <div className="row-main">
                <div className="row-name">{i.name}{i.qty > 1 && <span className="times"> ×{i.qty}</span>}</div>
                {(verdict || from || (i.qty > 1 && i.price)) && (
                  <div className="row-meta wrap">
                    {i.qty > 1 && i.price ? <span>{money(i.price * i.qty)}</span> : null}
                    {from && <span>≈ {L(`precio de ${from}`, `${from}'s price`)}</span>}
                    {verdict && <PriceNote verdict={verdict} />}
                  </div>
                )}
              </div>
              <PriceInput value={i.price} onCommit={(v, touched) => typePrice(i, v, touched)} ariaLabel={L(`Precio de ${i.name}`, `Price of ${i.name}`)} />
            </div>
          );
        })}
      </div>
      {missing > 0 && <div className="notice warn"><AlertTriangle size={16} /> {L(`${missing} sin precio. Se guardarán en L 0.00; puedes poner el total del recibo abajo.`, `${missing} without a price. They'll be saved as L 0.00; you can enter the receipt total below.`)}</div>}

      {borrowed > 0 && (
        <div className="notice">
          {borrowed === 1
            ? L(`Un precio es de otra tienda. Corrígelo con el recibo para que la app aprenda el de ${here}.`, `One price is another store's. Correct it from the receipt so the app learns the one at ${here}.`)
            : L(`${borrowed} precios son de otras tiendas. Corrígelos con el recibo para que la app aprenda los de ${here}.`, `${borrowed} prices are other stores'. Correct them from the receipt so the app learns the ones at ${here}.`)}
        </div>
      )}

      <div className="totals">
        <div><span>{L('Suma de productos', 'Sum of items')}</span><b>{money(sum)}</b></div>
        <label>
          <span>{L('Total del recibo (opcional)', 'Receipt total (optional)')}</span>
          <PriceInput live value={receipt} onCommit={setReceipt} placeholder={sum.toFixed(2)} ariaLabel={L('Total del recibo', 'Receipt total')} />
        </label>
        {month && (
          <div className={'hint' + (month.left < total ? ' bad' : '')}>
            {month.left - total >= 0
              ? L(`Después de esta compra te quedan ${money(month.left - total, 0)} del presupuesto del mes.`, `After this trip you'll have ${money(month.left - total, 0)} left in this month's budget.`)
              : L(`Con esta compra te pasas del presupuesto del mes por ${money(total - month.left, 0)}.`, `This trip puts you ${money(total - month.left, 0)} over this month's budget.`)}
          </div>
        )}
      </div>
    </Sheet>
  );
}
