import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Check, ChevronDown, Plus, ScanBarcode, Search, ShoppingCart, Sparkles, Trash2 } from 'lucide-react';
import { addItem, autoPriceMissing, cartTotal, finishTrip, linkProduct, pricingNow, setChecked, subscribePricing } from '../lib/actions';
import { CATEGORIES, categoryDef, storeDef } from '../lib/catalog';
import { db, useCollection } from '../lib/db';
import { dateShort, fromDateInput, money, toDateInput } from '../lib/format';
import { useL } from '../lib/i18n';
import { budgetStatus, knownNames, usualsDue } from '../lib/insights';
import { normalize, parseEntry } from '../lib/match';
import { setPrefs, usePrefs } from '../lib/prefs';
import type { CategoryId, Item } from '../lib/types';
import { PriceSearch } from './PricesScreen';
import { Scanner } from './Scanner';
import { Avatar, Empty, PriceInput, Qty, Sheet, StoreChips, StoreDot, toast } from './ui';

export function ListScreen() {
  const L = useL();
  const prefs = usePrefs();
  const items = useCollection('items');
  const trips = useCollection('trips');
  const settings = useCollection('meta').find((m) => m.id === 'settings');
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [checkout, setCheckout] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [cartOpen, setCartOpen] = useState(true);

  const open = items.filter((i) => !i.checked).sort((a, b) => a.createdAt - b.createdAt);
  const cart = items.filter((i) => i.checked).sort((a, b) => (b.checkedAt ?? 0) - (a.checkedAt ?? 0));
  const inCart = cartTotal(items);
  const toBuy = open.reduce((s, i) => s + (i.price ?? 0) * i.qty, 0);
  const unpriced = open.filter((i) => i.price == null).length;

  // Anything on the list without a price gets one from the stores on its own.
  useEffect(() => { autoPriceMissing(items); }, [items]);

  const now = Date.now();
  const usuals = useMemo(() => usualsDue(trips, items, now), [trips, items]); // eslint-disable-line react-hooks/exhaustive-deps
  const names = useMemo(() => knownNames(trips), [trips]);
  const suggestions = useMemo(() => {
    const q = normalize(parseEntry(text).name);
    if (q.length < 2) return [];
    const onList = new Set(items.map((i) => normalize(i.name)));
    return names.filter((n) => normalize(n.name).includes(q) && !onList.has(normalize(n.name))).slice(0, 4);
  }, [text, names, items]);

  const submit = (raw = text) => {
    const { name, qty } = parseEntry(raw);
    if (!name) return;
    const dup = open.find((i) => normalize(i.name) === normalize(name));
    if (dup) {
      void db.patch('items', dup.id, { qty: dup.qty + qty });
      toast(L(`${dup.name}: ahora ${dup.qty + qty}`, `${dup.name}: now ${dup.qty + qty}`));
    } else {
      const known = names.find((n) => normalize(n.name) === normalize(name));
      addItem(name, { qty, ...(known ? { category: known.category, price: known.price } : {}) });
    }
    setText('');
  };

  const budget = prefs.tripBudget;
  const over = budget > 0 && inCart > budget;
  const month = settings?.monthlyBudget ? budgetStatus(trips, settings.monthlyBudget, now) : null;
  const editingItem = items.find((i) => i.id === editing);
  // Initials only earn their space when more than one person is adding things.
  const showWho = new Set(items.map((i) => i.addedBy)).size > 1;

  return (
    <div className="screen">
      <section className="card summary">
        <div className="summary-row">
          <div>
            <div className="label">{L('En el carrito', 'In the cart')}</div>
            <div className={'big' + (over ? ' over' : '')}>{money(inCart)}</div>
          </div>
          <div className="right">
            <div className="label">{L('Falta por comprar', 'Still to buy')}</div>
            <div className="mid">≈ {money(toBuy)}</div>
            {unpriced > 0 && <div className="hint">{L(`${unpriced} sin precio`, `${unpriced} without a price`)}</div>}
          </div>
        </div>
        {budget > 0 && (
          <div className="meter-wrap">
            <div className="meter" role="progressbar" aria-valuenow={Math.round((inCart / budget) * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div className={'meter-fill' + (over ? ' crit' : inCart + toBuy > budget ? ' warn' : '')} style={{ width: Math.min(100, (inCart / budget) * 100) + '%' }} />
            </div>
            <div className="hint">
              {over
                ? L(`⚠ Te pasaste por ${money(inCart - budget)}`, `⚠ Over by ${money(inCart - budget)}`)
                : inCart + toBuy > budget
                  ? L(`⚠ La lista completa pasaría el presupuesto por ${money(inCart + toBuy - budget)}`, `⚠ The full list would go over by ${money(inCart + toBuy - budget)}`)
                  : L(`Quedan ${money(budget - inCart)} de ${money(budget, 0)}`, `${money(budget - inCart)} left of ${money(budget, 0)}`)}
            </div>
          </div>
        )}
        <div className="summary-foot">
          <label className="inline-field">
            {L('Presupuesto de hoy', "Today's budget")}
            <PriceInput value={budget || undefined} placeholder="—" onCommit={(v) => setPrefs({ tripBudget: v ?? 0 })} ariaLabel={L('Presupuesto de hoy', "Today's budget")} />
          </label>
          {month && (
            <span className="hint">
              {L('Mes:', 'Month:')} {month.left >= 0 ? L(`quedan ${money(month.left, 0)}`, `${money(month.left, 0)} left`) : L(`excedido ${money(-month.left, 0)}`, `over by ${money(-month.left, 0)}`)}
            </span>
          )}
        </div>
      </section>

      <div className="section-label">{L('Comprando en', 'Shopping at')}</div>
      <StoreChips value={prefs.store} onChange={(store) => setPrefs({ store })} otherLabel={L('Otro', 'Other')} scroll />

      <form className="add-bar" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={L('Agregar… ej. “2 leche”', 'Add… e.g. “2 milk”')}
          aria-label={L('Agregar producto', 'Add item')}
          enterKeyHint="done"
          autoComplete="off"
        />
        <button type="submit" className="btn btn-primary btn-square" aria-label={L('Agregar', 'Add')} disabled={!text.trim()}><Plus size={22} /></button>
      </form>
      {suggestions.length > 0 && (
        <div className="suggest">
          {suggestions.map((s) => (
            <button key={s.name} onClick={() => submit(s.name)}>
              <span>{categoryDef(s.category).emoji} {s.name}</span>
              <span className="hint">{money(s.price)}</span>
            </button>
          ))}
        </div>
      )}

      {usuals.length > 0 && !text && (
        <div className="usuals">
          <div className="section-label"><Sparkles size={14} /> {L('Sueles comprar', 'You usually buy')}</div>
          <div className="chips chips-scroll">
            {usuals.map((u) => (
              <button key={u.name} className="chip" onClick={() => addItem(u.name, { category: u.category, price: u.lastPrice, ean: u.ean })}>
                <Plus size={14} /> {u.name}
                <span className="hint">{L(`hace ${Math.round(u.daysSince)} d`, `${Math.round(u.daysSince)} d ago`)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {items.length === 0 && (
        <Empty emoji="🛒" title={L('La lista está vacía', 'The list is empty')}>
          {L('Escribe arriba lo que necesitas. Quien comparta la lista contigo lo verá al instante.', 'Type what you need above. Whoever shares the list with you sees it right away.')}
        </Empty>
      )}

      {CATEGORIES.map((cat) => {
        const group = open.filter((i) => i.category === cat.id);
        if (!group.length) return null;
        return (
          <section key={cat.id} className="group">
            <h2 className="group-title">{cat.emoji} {L(cat.es, cat.en)} <span>{group.length}</span></h2>
            <div className="card list">
              {group.map((i) => <ItemRow key={i.id} item={i} showWho={showWho} onOpen={() => setEditing(i.id)} />)}
            </div>
          </section>
        );
      })}

      {cart.length > 0 && (
        <section className="group">
          <button className="group-title group-toggle" onClick={() => setCartOpen(!cartOpen)} aria-expanded={cartOpen}>
            <ShoppingCart size={16} /> {L('En el carrito', 'In the cart')} <span>{cart.length}</span>
            <ChevronDown size={18} className={cartOpen ? 'flip' : ''} />
          </button>
          {cartOpen && (
            <div className="card list">
              {cart.map((i) => <ItemRow key={i.id} item={i} showWho={showWho} onOpen={() => setEditing(i.id)} />)}
            </div>
          )}
        </section>
      )}

      <div className="action-bar">
        <button className="btn btn-dark" onClick={() => setScanning(true)}>
          <ScanBarcode size={20} /> {L('Escanear', 'Scan')}
        </button>
        <button className="btn btn-primary grow" disabled={!cart.length} onClick={() => setCheckout(true)}>
          {!cart.length && <Check size={20} />} {L('Terminar compra', 'Finish trip')}{cart.length ? ` · ${money(inCart)}` : ''}
        </button>
      </div>

      {editingItem && <ItemSheet item={editingItem} onClose={() => setEditing(null)} />}
      {checkout && <CheckoutSheet onClose={() => setCheckout(false)} />}
      {scanning && <Scanner onClose={() => setScanning(false)} />}
    </div>
  );
}

function ItemRow({ item, showWho, onOpen }: { item: Item; showWho: boolean; onOpen: () => void }) {
  const L = useL();
  const fetching = useSyncExternalStore(subscribePricing, pricingNow).has(item.id) && !item.checked && item.price == null;
  return (
    <div className={'row' + (item.checked ? ' row-done' : '')} onClick={onOpen}>
      <button
        className={'check' + (item.checked ? ' check-on' : '')}
        role="checkbox"
        aria-checked={item.checked}
        aria-label={item.name}
        onClick={(e) => { e.stopPropagation(); navigator.vibrate?.(12); setChecked(item, !item.checked); }}
      >
        {item.checked && <Check size={18} strokeWidth={3} />}
      </button>
      <div className="row-main">
        <div className="row-name">{item.name}{item.qty > 1 && <span className="times"> ×{item.qty}</span>}</div>
        {item.productName && normalize(item.productName) !== normalize(item.name) && <div className="row-meta"><span className="clip">{item.productName}</span></div>}
        {(item.note || fetching || (!item.checked && item.price != null)) && (
          <div className="row-meta">
            {fetching && <span className="nowrap">{L('Buscando precio…', 'Finding price…')}</span>}
            {!item.checked && item.price != null && (
              <span className="nowrap">≈ {money(item.price * item.qty)}{item.priceStore ? ` · ${storeDef(item.priceStore).name}` : ''}</span>
            )}
            {item.note && <span className="clip">📝 {item.note}</span>}
          </div>
        )}
      </div>
      {showWho && <Avatar name={item.addedBy} />}
      {item.checked ? (
        <PriceInput value={item.price} onCommit={(v) => void db.patch('items', item.id, { price: v })} ariaLabel={L(`Precio de ${item.name}`, `Price of ${item.name}`)} />
      ) : (
        <Qty value={item.qty} onChange={(qty) => void db.patch('items', item.id, { qty })} />
      )}
    </div>
  );
}

function ItemSheet({ item, onClose }: { item: Item; onClose: () => void }) {
  const L = useL();
  const [picking, setPicking] = useState(false);
  const patch = (data: Partial<Item>) => void db.patch('items', item.id, data);
  return (
    <Sheet title={L('Editar producto', 'Edit item')} onClose={onClose}>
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
          <PriceInput value={item.price} onCommit={(price) => patch({ price })} className="price-wide" />
        </label>
      </div>
      <label className="field">
        <span>{L('Pasillo', 'Aisle')}</span>
        <select value={item.category} onChange={(e) => patch({ category: e.target.value as CategoryId })}>
          {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.emoji} {L(c.es, c.en)}</option>)}
        </select>
      </label>
      <label className="field">
        <span>{L('Nota', 'Note')}</span>
        <input defaultValue={item.note ?? ''} placeholder={L('Marca, tamaño, “maduros”…', 'Brand, size, “ripe ones”…')} onBlur={(e) => patch({ note: e.target.value.trim() })} />
      </label>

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

function CheckoutSheet({ onClose }: { onClose: () => void }) {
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
  const total = receipt ?? sum;
  const month = settings?.monthlyBudget ? budgetStatus(trips, settings.monthlyBudget, Date.now()) : null;

  const save = () => {
    const trip = finishTrip({ store, date, receiptTotal: receipt });
    if (!trip) return;
    setPrefs({ tripBudget: 0 });
    onClose();
    toast(L(`Compra guardada: ${money(trip.total)}`, `Trip saved: ${money(trip.total)}`), { tone: 'ok', ms: 4000 });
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
      <div className="card list flat">
        {cart.map((i) => (
          <div className="row" key={i.id}>
            <div className="row-main">
              <div className="row-name">{i.name}{i.qty > 1 && <span className="times"> ×{i.qty}</span>}</div>
              {i.qty > 1 && i.price ? <div className="row-meta"><span>{money(i.price * i.qty)}</span></div> : null}
            </div>
            <PriceInput value={i.price} onCommit={(v) => void db.patch('items', i.id, { price: v })} ariaLabel={L(`Precio de ${i.name}`, `Price of ${i.name}`)} />
          </div>
        ))}
      </div>
      {missing > 0 && <div className="notice warn">⚠ {L(`${missing} sin precio. Se guardarán en L 0.00; puedes poner el total del recibo abajo.`, `${missing} without a price. They'll be saved as L 0.00; you can enter the receipt total below.`)}</div>}

      <div className="totals">
        <div><span>{L('Suma de productos', 'Sum of items')}</span><b>{money(sum)}</b></div>
        <label>
          <span>{L('Total del recibo (opcional)', 'Receipt total (optional)')}</span>
          <PriceInput value={receipt} onCommit={setReceipt} placeholder={sum.toFixed(2)} ariaLabel={L('Total del recibo', 'Receipt total')} />
        </label>
        {month && (
          <div className="hint">
            {month.left - total >= 0
              ? L(`Después de esta compra te quedan ${money(month.left - total, 0)} del presupuesto del mes.`, `After this trip you'll have ${money(month.left - total, 0)} left in this month's budget.`)
              : L(`⚠ Con esta compra pasas el presupuesto del mes por ${money(total - month.left, 0)}.`, `⚠ This trip puts you ${money(total - month.left, 0)} over this month's budget.`)}
          </div>
        )}
      </div>
    </Sheet>
  );
}
