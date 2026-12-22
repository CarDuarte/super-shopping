import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AlertTriangle, Check, ChevronDown, Pencil, Plus, ScanBarcode, ShoppingCart, Sparkles, StickyNote } from 'lucide-react';
import { addItem, autoPriceMissing, cartTotal, pricingNow, setChecked, subscribePricing, typePrice } from '../lib/actions';
import { useAwake } from '../lib/awake';
import { categoryDef, storeDef } from '../lib/catalog';
import { db, useCollection } from '../lib/db';
import { money } from '../lib/format';
import { useL, type Tr } from '../lib/i18n';
import { budgetStatus, usualsDue, type Usual } from '../lib/insights';
import { normalize } from '../lib/match';
import { isBorrowed, judgePrice, memoryOf, type Verdict } from '../lib/memory';
import { usePrefs } from '../lib/prefs';
import { aisleOrder } from '../lib/route';
import type { CategoryId, Item, Trip } from '../lib/types';
import { AddSheet } from './AddSheet';
import { AisleIcon, Basket } from './art';
import { DinnerSheet, TonightCard } from './DinnerSheet';
import { BudgetSheet, CheckoutSheet, ItemSheet, StoreSheet } from './ListSheets';
import { Receipt } from './Receipt';
import { Scanner } from './Scanner';
import { Avatar, Empty, Header, PriceInput, PriceNote, Qty, StoreDot } from './ui';

/** Something in the cart this recently means someone is walking the store right now. */
const SHOPPING = 45 * 60000;

export function ListScreen({ onSpending }: { onSpending: () => void }) {
  const L = useL();
  const prefs = usePrefs();
  const items = useCollection('items');
  const trips = useCollection('trips');
  const settings = useCollection('meta').find((m) => m.id === 'settings');
  const [open, setOpen] = useState<'add' | 'dinner' | 'store' | 'budget' | 'checkout' | 'scan' | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(true);
  const [paid, setPaid] = useState<{ trip: Trip; budget: number } | null>(null);
  const now = useMinute();
  const held = useHeld(items);

  // Anything on the list without a price gets one from the stores on its own.
  useEffect(() => { autoPriceMissing(items); }, [items]);

  const todo = items.filter((i) => !i.checked || held.has(i.id)).sort((a, b) => a.createdAt - b.createdAt);
  const cart = items.filter((i) => i.checked && !held.has(i.id)).sort((a, b) => (b.checkedAt ?? 0) - (a.checkedAt ?? 0));
  const inCart = cartTotal(items);
  const left = items.filter((i) => !i.checked);
  const toBuy = left.reduce((s, i) => s + (i.price ?? 0) * i.qty, 0);
  const picked = items.length - left.length;
  useAwake(prefs.awake && items.some((i) => i.checked && now - (i.checkedAt ?? 0) < SHOPPING));

  const { order, learnedFrom } = useMemo(() => aisleOrder(trips, prefs.store), [trips, prefs.store]);
  const aisles = order.filter((id) => items.some((i) => i.category === id));
  const memory = memoryOf(trips);
  // In the cart, what matters is this store's price; another one's says nothing until it's corrected.
  const verdict = (i: Item) => (i.checked && isBorrowed(i, prefs.store) ? null : judgePrice(memory, i, prefs.store, now));
  const usuals = useMemo(() => usualsDue(trips, items, now), [trips, items, now]);
  const month = settings?.monthlyBudget ? budgetStatus(trips, settings.monthlyBudget, now) : null;
  const editingItem = items.find((i) => i.id === editing);
  // Initials only earn their space when more than one person is adding things.
  const showWho = new Set(items.map((i) => i.addedBy)).size > 1;
  const store = prefs.store === 'other' ? L('Otra tienda', 'Another store') : storeDef(prefs.store).name;
  const tonight = <TonightCard now={now} onOpen={() => setOpen('dinner')} />;
  const goTo = (id: CategoryId) => document.getElementById('aisle-' + id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });

  return (
    <>
      <Header
        left={
          <button className="store-pick" onClick={() => setOpen('store')} aria-haspopup="dialog" aria-label={L(`Comprando en ${store}. Cambiar de tienda`, `Shopping at ${store}. Change store`)}>
            <StoreDot store={prefs.store} size={24} /> <b>{store}</b> <ChevronDown size={18} />
          </button>
        }
      >
        <Money items={items} inCart={inCart} toBuy={toBuy} budget={prefs.tripBudget} monthLeft={month?.left ?? null} onBudget={() => setOpen('budget')} />
      </Header>

      {aisles.length > 2 && (
        <nav className="rail" aria-label={L('Pasillos', 'Aisles')}>
          {aisles.map((id, i) => {
            const n = left.filter((x) => x.category === id).length;
            const next = n > 0 && aisles.slice(0, i).every((a) => !left.some((x) => x.category === a));
            const name = L(categoryDef(id).es, categoryDef(id).en);
            return (
              <button key={id} className={'stop' + (n ? '' : ' stop-done') + (next ? ' stop-next' : '')} disabled={!n} onClick={() => goTo(id)}
                aria-label={n ? L(`${name}: faltan ${n}`, `${name}: ${n} left`) : L(`${name}: listo`, `${name}: done`)}>
                <AisleIcon id={id} size={2.6} />
                <i>{n || <Check size={12} strokeWidth={4} />}</i>
              </button>
            );
          })}
        </nav>
      )}

      <div className="screen">
        {learnedFrom > 0 && aisles.length > 2 && left.length > 0 && (
          <p className="route-note"><Sparkles size={14} /> {L(`En el orden en que recorres ${store}`, `In the order you walk ${store}`)}</p>
        )}

        {items.length === 0 && (
          <Empty art={<Basket />} title={L('La lista está vacía', 'The list is empty')}>
            {L('Agrega lo que falta en casa. Quien comparta la lista lo ve al instante.', "Add what's missing at home. Whoever shares the list sees it right away.")}
          </Empty>
        )}
        {usuals.length > 0 && picked === 0 && <DueCard usuals={usuals} onPick={() => setOpen('add')} />}
        {picked === 0 && tonight}

        {items.length > 0 && left.length === 0 && held.size === 0 && (
          <section className="card all-done">
            <span className="all-done-mark"><Check size={26} strokeWidth={3} /></span>
            <div className="grow">
              <h2>{L('No falta nada', 'Nothing left to get')}</h2>
              <p className="sub">{L(`Las ${items.length} cosas de la lista están en el carrito.`, `All ${items.length} things on the list are in the cart.`)}</p>
            </div>
          </section>
        )}

        {order.map((id) => {
          const group = todo.filter((i) => i.category === id);
          if (!group.length) return null;
          return (
            <section key={id} id={'aisle-' + id} className="group aisle">
              <h2 className="group-title"><AisleIcon id={id} size={1.75} /> {L(categoryDef(id).es, categoryDef(id).en)} <span>{group.length}</span></h2>
              <div className="card list">
                {group.map((i) => <ItemRow key={i.id} item={i} verdict={verdict(i)} showWho={showWho} onOpen={() => setEditing(i.id)} />)}
              </div>
            </section>
          );
        })}

        {cart.length > 0 && (
          <section className="group">
            <button className="group-title group-toggle" onClick={() => setCartOpen(!cartOpen)} aria-expanded={cartOpen}>
              <span className="cart-icon"><ShoppingCart size={16} /></span> {L('En el carrito', 'In the cart')} <span>{cart.length}</span>
              <ChevronDown size={18} className={cartOpen ? 'flip' : ''} />
            </button>
            {cartOpen && (
              <div className="card list">
                {cart.map((i) => <ItemRow key={i.id} item={i} verdict={verdict(i)} showWho={showWho} onOpen={() => setEditing(i.id)} />)}
              </div>
            )}
          </section>
        )}
        {/* In the store the list goes first, but what's for dinner still comes up. */}
        {picked > 0 && tonight}
      </div>

      <div className="action-bar">
        {picked === 0 ? (
          <button className="add-pill" onClick={() => setOpen('add')}><Plus size={22} /> {L('Agregar a la lista', 'Add to the list')}</button>
        ) : (
          <button className="btn btn-outline btn-square" onClick={() => setOpen('add')} aria-label={L('Agregar a la lista', 'Add to the list')}><Plus size={24} /></button>
        )}
        <button className="btn btn-dark btn-square" onClick={() => setOpen('scan')} aria-label={L('Escanear un código de barras', 'Scan a barcode')}><ScanBarcode size={24} /></button>
        {picked > 0 && (
          <button className="btn btn-primary grow" onClick={() => setOpen('checkout')}>{L('Terminar', 'Finish')} · {money(inCart)}</button>
        )}
      </div>

      {open === 'add' && <AddSheet onClose={() => setOpen(null)} onDinner={() => setOpen('dinner')} />}
      {open === 'dinner' && <DinnerSheet now={now} onClose={() => setOpen(null)} />}
      {open === 'store' && <StoreSheet onClose={() => setOpen(null)} />}
      {open === 'budget' && <BudgetSheet onClose={() => setOpen(null)} />}
      {open === 'checkout' && <CheckoutSheet onClose={() => setOpen(null)} onSaved={(trip, budget) => { setOpen(null); setPaid({ trip, budget }); }} />}
      {open === 'scan' && <Scanner onClose={() => setOpen(null)} />}
      {editingItem && <ItemSheet item={editingItem} onClose={() => setEditing(null)} />}
      {paid && <Receipt {...paid} onClose={() => setPaid(null)} onSpending={() => { setPaid(null); onSpending(); }} />}
    </>
  );
}

/** The time, moving on once a minute: enough to notice that nobody is shopping any more. */
function useMinute(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/**
 * Things checked off a moment ago stay where they were for a blink, so the eye can follow them and
 * a slip of the thumb can be undone in place. The other phone's checks do the same.
 */
function useHeld(items: Item[]): ReadonlySet<string> {
  const [held, setHeld] = useState<ReadonlySet<string>>(new Set());
  const was = useRef<Map<string, boolean> | null>(null);
  // Before the screen is painted, or they would jump to the cart and back.
  useLayoutEffect(() => {
    const fresh = items.filter((i) => i.checked && was.current?.get(i.id) === false).map((i) => i.id);
    was.current = new Map(items.map((i) => [i.id, i.checked]));
    if (!fresh.length) return;
    setHeld((h) => new Set([...h, ...fresh]));
    setTimeout(() => setHeld((h) => new Set([...h].filter((id) => !fresh.includes(id)))), 800);
  }, [items]);
  return held;
}

/** What's in the cart, what the whole list comes to, and how both sit against today's budget. */
function Money({ items, inCart, toBuy, budget, monthLeft, onBudget }: { items: Item[]; inCart: number; toBuy: number; budget: number; monthLeft: number | null; onBudget: () => void }) {
  const L = useL();
  const all = inCart + toBuy;
  const unpriced = items.filter((i) => !i.checked && i.price == null).length;
  // At home the question is what the list will cost; in the store, what's in the cart already.
  const planning = !items.some((i) => i.checked);
  const scale = Math.max(budget, all) || 1;
  const over = budget > 0 && inCart > budget;
  const willBeOver = budget > 0 && !over && all > budget;
  const note = over
    ? L(`Te pasaste por ${money(inCart - budget)}`, `Over by ${money(inCart - budget)}`)
    : willBeOver
      ? L(`Con toda la lista te pasas por ${money(all - budget, 0)}`, `The whole list goes ${money(all - budget, 0)} over`)
      : budget > 0 && planning && items.length > 0
        ? L(`Te sobrarían ${money(budget - all, 0)} de ${money(budget, 0)}`, `${money(budget - all, 0)} to spare out of ${money(budget, 0)}`)
      : budget > 0
        ? L(`Te quedan ${money(budget - inCart, 0)} de ${money(budget, 0)}`, `${money(budget - inCart, 0)} left of ${money(budget, 0)}`)
        : monthLeft !== null
          ? monthLeft >= 0 ? L(`Este mes te quedan ${money(monthLeft, 0)}`, `${money(monthLeft, 0)} left this month`) : L(`Este mes van ${money(-monthLeft, 0)} de más`, `${money(-monthLeft, 0)} over this month`)
          : L('Poner presupuesto de hoy', "Set today's budget");
  return (
    <button className="sums" onClick={onBudget} aria-haspopup="dialog">
      {items.length === 0 ? (
        <b className="sums-ask">{L('¿Qué falta en casa?', 'What are you out of?')}</b>
      ) : (
        <span className="sums-row">
          <span>
            <span className="sums-label">{planning ? L('Toda la lista', 'The whole list') : L('En el carrito', 'In the cart')}</span>
            <b className="sums-big">{planning ? `≈ ${money(all, 0)}` : money(inCart)}</b>
          </span>
          <span className="right">
            <span className="sums-label">{planning ? L('Por comprar', 'To buy') : L('Toda la lista', 'The whole list')}</span>
            <b className="sums-mid">{planning ? count(items.length, L) : `≈ ${money(all, 0)}`}</b>
          </span>
        </span>
      )}
      {all > 0 && (
        <span className="sums-bar" role="img" aria-label={L(`${money(inCart)} en el carrito de ${money(scale, 0)}`, `${money(inCart)} in the cart out of ${money(scale, 0)}`)}>
          <i className={'in' + (over ? ' over' : '')} style={{ width: (inCart / scale) * 100 + '%' }} />
          <i className="soon" style={{ width: (toBuy / scale) * 100 + '%' }} />
          {budget > 0 && all > budget && <i className="limit" style={{ left: (budget / scale) * 100 + '%' }} />}
        </span>
      )}
      <span className="sums-note">
        <span>{(over || willBeOver) && <AlertTriangle size={14} />} {note} {budget === 0 && <Pencil size={12} />}</span>
        {unpriced > 0 && <span>{L(`${unpriced} sin precio`, `${unpriced} without a price`)}</span>}
      </span>
    </button>
  );
}

function count(n: number, L: Tr): string {
  return n === 1 ? L('1 cosa', '1 thing') : L(`${n} cosas`, `${n} things`);
}

/** What's bought on a rhythm and is due again: all of it in one tap, or pick. */
function DueCard({ usuals, onPick }: { usuals: Usual[]; onPick: () => void }) {
  const L = useL();
  const names = usuals.map((u) => u.name).join(', ');
  const addAll = () => usuals.forEach((u) => addItem(u.name, { qty: u.qty, category: u.category, ean: u.ean }));
  return (
    <section className="card due">
      <button className="due-text" onClick={onPick}>
        <Sparkles size={18} />
        <span><b>{L('Ya toca:', 'Due again:')}</b> {names}</span>
      </button>
      <button className="btn btn-primary btn-sm" onClick={addAll}><Plus size={16} /> {usuals.length === 1 ? L('Agregar', 'Add') : L(`Las ${usuals.length}`, `All ${usuals.length}`)}</button>
    </section>
  );
}

function ItemRow({ item, verdict, showWho, onOpen }: { item: Item; verdict: Verdict | null; showWho: boolean; onOpen: () => void }) {
  const L = useL();
  const fetching = useSyncExternalStore(subscribePricing, pricingNow).has(item.id) && !item.checked && item.price == null;
  const linked = item.productName && normalize(item.productName) !== normalize(item.name) ? item.productName : null;
  const total = item.price != null && !item.checked ? item.price * item.qty : null;
  // The store only when the price comes from another one: they know where they're shopping.
  const { store } = usePrefs();
  const elsewhere = isBorrowed(item, store) && !verdict?.cheaper ? storeDef(item.priceStore!).name : null;
  return (
    <div className={'row' + (item.checked ? ' row-done' : '')} onClick={onOpen}>
      <button
        className={'check' + (item.checked ? ' check-on' : '')}
        role="checkbox"
        aria-checked={item.checked}
        aria-label={item.name}
        onClick={(e) => { e.stopPropagation(); navigator.vibrate?.(12); setChecked(item, !item.checked); }}
      >
        {item.checked && <Check size={18} strokeWidth={3.5} />}
      </button>
      <div className="row-main">
        <div className="row-name">{item.name}{item.qty > 1 && item.checked && <span className="times"> ×{item.qty}</span>}</div>
        {linked && <div className="row-meta"><span className="clip">{linked}</span></div>}
        {(item.note || fetching || total !== null || verdict || elsewhere) && (
          <div className="row-meta wrap">
            {fetching && <span className="nowrap">{L('Buscando precio…', 'Finding price…')}</span>}
            {total !== null && <span className="nowrap">≈ {money(total)}{elsewhere ? ` · ${elsewhere}` : ''}</span>}
            {total === null && elsewhere && <span className="nowrap">≈ {L(`precio de ${elsewhere}`, `${elsewhere}'s price`)}</span>}
            {verdict && <PriceNote verdict={verdict} />}
            {item.note && <span className="note-text"><StickyNote size={13} /> {item.note}</span>}
          </div>
        )}
      </div>
      {showWho && !item.checked && <Avatar name={item.addedBy} />}
      {item.checked ? (
        <PriceInput value={item.price} onCommit={(v, touched) => typePrice(item, v, touched)} ariaLabel={L(`Precio de ${item.name}`, `Price of ${item.name}`)} />
      ) : (
        <Qty quiet value={item.qty} onChange={(qty) => void db.patch('items', item.id, { qty })} />
      )}
    </div>
  );
}
