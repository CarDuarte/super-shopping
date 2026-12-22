import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, ChevronRight, Circle, Clock, CookingPot, Plus, ShoppingCart } from 'lucide-react';
import { addFor, addItem, notCooked, sayCooked, sayHas, sayOut, undoAdd } from '../lib/actions';
import { CATEGORIES } from '../lib/catalog';
import { useCollection } from '../lib/db';
import type { Food } from '../lib/foods';
import { useL, type Tr } from '../lib/i18n';
import { atHome, daysAgo, meetsIt, planDinners, shelf, toBuy, worthAsking, type Dinner, type Need, type Plan, type Stock } from '../lib/kitchen';
import { isInSeason, isListed, type Meal } from '../lib/meals';
import { setPrefs, usePrefs } from '../lib/prefs';
import { AisleIcon, Pot } from './art';
import { Qty, Sheet, toast } from './ui';

/** What's probably at home, up to date with whatever either phone says or buys. */
export function useHome(now: number): Map<string, Stock> {
  const trips = useCollection('trips');
  const items = useCollection('items');
  const kitchen = useCollection('meta').find((m) => m.id === 'kitchen');
  return useMemo(() => atHome(trips, items, kitchen, now), [trips, items, kitchen, now]);
}

function usePlan(home: Map<string, Stock>, now: number): Plan {
  const { people } = usePrefs();
  const items = useCollection('items');
  const kitchen = useCollection('meta').find((m) => m.id === 'kitchen');
  return useMemo(() => planDinners(home, items, kitchen, people, now), [home, items, kitchen, people, now]);
}

// ---------- saying it ----------

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** "tomates, cebolla y arroz", for the middle of a sentence. */
function joined(names: string[], L: Tr): string {
  const all = names.map(lower);
  return all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} ${L('y', 'and')} ${all[all.length - 1]}`;
}

const names = (needs: Need[], L: Tr) => joined(needs.map((n) => n.name), L);

/** What something on the list is for. */
export function forMeal(meal: Meal, L: Tr): string {
  return L(`Para ${lower(meal.es)}`, `For ${lower(meal.en)}`);
}

function ago(at: number, now: number, L: Tr): string {
  const days = daysAgo(at, now);
  if (days === 0) return L('hoy', 'today');
  if (days === 1) return L('ayer', 'yesterday');
  if (days < 14) return L(`hace ${days} días`, `${days} days ago`);
  return days < 60 ? L(`hace ${Math.round(days / 7)} semanas`, `${Math.round(days / 7)} weeks ago`) : L(`hace ${Math.round(days / 30)} meses`, `${Math.round(days / 30)} months ago`);
}

/** What a guess rests on. It says only what's known, when it was bought or who said what, and leaves the rest to them. */
export function because(stock: Stock | undefined, now: number, L: Tr): string {
  if (!stock) return L('No sale en tus compras', "It isn't in your trips");
  const when = ago(stock.at, now, L);
  if (stock.why === 'cart') return L('Está en el carrito', "It's in the cart");
  if (stock.why === 'list') return L('Está otra vez en la lista', "It's back on the list");
  if (stock.why === 'cooked') return L(`Se usó ${when} en ${lower(stock.meal!.es)}`, `Used ${when} for ${lower(stock.meal!.en)}`);
  if (stock.why === 'said') return stock.status === 'gone' ? L(`Anotado ${when}: ya no hay`, `Noted ${when}: we're out`) : L(`Anotado ${when}: sí hay`, `Noted ${when}: we have it`);
  return stock.status === 'gone' ? L(`La última compra fue ${when}`, `Last bought ${when}`) : L(`Se compró ${when}`, `Bought ${when}`);
}

function time(minutes: number): string {
  return minutes < 60 ? `≈ ${minutes} min` : `≈ ${Math.floor(minutes / 60)}${minutes % 60 ? '½' : ''} h`;
}

// ---------- on the list screen ----------

/** Tonight's best idea and what stands in its way, in one line. */
function teaser(plan: Plan, L: Tr): string {
  if (plan.today.length) return L(`Hoy: ${joined(plan.today.map((m) => m.es), L)}. ¡Buen provecho!`, `Tonight: ${joined(plan.today.map((m) => m.en), L)}. Enjoy!`);
  const best = plan.ready[0] ?? plan.close[0];
  if (!best) return L('Ideas con lo que haya en casa', 'Ideas with whatever is at home');
  const ask = L(`¿${best.meal.es}?`, `${best.meal.en}?`);
  const buy = toBuy(best.needs);
  if (buy.length) return `${ask} ${L(`Solo ${buy.length > 1 ? 'faltan' : 'falta'} ${names(buy, L)}`, `Only ${names(buy, L)} missing`)}`;
  if (best.missing.length) return `${ask} ${L('Lo que falta está en la lista', "What's missing is on the list")}`;
  if (best.maybe.length) return `${ask} ${L(`Revisa si queda: ${names(best.maybe, L)}`, `Check for: ${names(best.maybe, L)}`)}`;
  return `${ask} ${L('Parece que hay todo', 'It all seems to be there')}`;
}

/** The way in from the list: the question, with an answer already. */
export function TonightCard({ now, onOpen }: { now: number; onOpen: () => void }) {
  const L = useL();
  const plan = usePlan(useHome(now), now);
  return (
    <button className="card tonight" onClick={onOpen} aria-haspopup="dialog">
      <Pot />
      <span className="grow">
        <b>{L('¿Qué cocinamos hoy?', 'What can we cook tonight?')}</b>
        <span className="tonight-idea">{teaser(plan, L)}</span>
      </span>
      <ChevronRight size={20} />
    </button>
  );
}

// ---------- the sheet ----------

/** What could be cooked tonight with what's probably at home, and what's probably at home, to put right with a tap. */
export function DinnerSheet({ now, onClose }: { now: number; onClose: () => void }) {
  const L = useL();
  const trips = useCollection('trips');
  const home = useHome(now);
  const plan = usePlan(home, now);
  const top = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<'dinners' | 'home'>('dinners');
  const [open, setOpen] = useState<string | null>(null);
  const all = [...plan.ready, ...plan.close, ...plan.rest];
  const there = shelf(home, now).filter((s) => s.status === 'there').length;
  // These stay as they were when it was opened. Correcting something changes what comes first, and
  // nothing should jump away from under the thumb that's correcting it.
  const [first] = useState(() => (plan.ready[0] ?? plan.close[0])?.meal.id);
  const [ask] = useState(() => worthAsking(plan, 10));
  const [little] = useState(there < 5 || trips.length < 3);
  const [undo, setUndo] = useState<Record<string, () => void>>({});

  const idea = plan.today.length ? undefined : all.find((d) => d.meal.id === first) ?? (first ? all[0] : undefined);
  const others = (list: Dinner[]) => list.filter((d) => d !== idea);
  const opened = all.find((d) => d.meal.id === open);
  const show = (next: typeof view) => { setView(next); top.current?.parentElement?.scrollTo(0, 0); };
  const cook = (meal: Meal) => { setUndo({ ...undo, [meal.id]: sayCooked(meal, home) }); setOpen(null); show('dinners'); };
  const views: [typeof view, string][] = [['dinners', L('Cenas', 'Dinners')], ['home', L('En casa', 'At home') + (there ? ` · ${there}` : '')]];

  return (
    <Sheet title={L('¿Qué cocinamos hoy?', 'What can we cook tonight?')} onClose={onClose} full>
      <div ref={top} className="chips" role="radiogroup" aria-label={L('Qué ver', 'What to see')}>
        {views.map(([id, name]) => <button key={id} role="radio" aria-checked={view === id} className={'chip' + (view === id ? ' chip-on' : '')} onClick={() => show(id)}>{name}</button>)}
      </div>

      {view === 'home' ? <AtHome home={home} ask={ask} now={now} /> : (
        <>
          {plan.today.map((m) => <Cooked key={m.id} meal={m} home={home} now={now} onUndo={undo[m.id] ?? (() => notCooked(m))} />)}
          {idea && (
            <section className="card dish">
              <div className="dish-head">
                <span className="plate plate-big" aria-hidden="true">{idea.meal.emoji}</span>
                <div className="grow">
                  <h2>{L(idea.meal.es, idea.meal.en)}</h2>
                  <Facts meal={idea.meal} now={now} />
                </div>
              </div>
              <DinnerBody dinner={idea} home={home} now={now} onCook={() => cook(idea.meal)} />
            </section>
          )}
          {little && (
            <section className="card">
              <p>{!trips.length
                ? L('Todavía no hay compras guardadas. Con cada una que termines, la app irá sabiendo qué hay en casa; por ahora, toca lo que sí tienes y mira qué sale.', "There are no saved trips yet. With every one you finish, the app gets to know what's at home; for now, tap what you do have and see what comes up.")
                : trips.length < 3
                  ? L('Con tan pocas compras guardadas, la app todavía conoce poco tu cocina. Toca lo que también tienes y mira qué sale.', "With so few saved trips, the app doesn't know your kitchen well yet. Tap what else you have and see what comes up.")
                  : L('Por tus últimas compras, ya queda poco en casa. Toca lo que sí tienes y mira qué sale.', "Going by your latest trips, there isn't much left at home. Tap what you do have and see what comes up.")}</p>
              <Ask foods={ask} home={home} />
            </section>
          )}

          <Group title={L('Parece que hay todo', 'It all seems to be there')} dinners={others(plan.ready)} show={5} onOpen={setOpen} />
          <Group title={L('Falta una o dos cosas', 'One or two things short')} dinners={others(plan.close)} show={5} onOpen={setOpen} />
          <Group title={all.length > plan.rest.length ? L('Otras ideas', 'Other ideas') : L('Ideas', 'Ideas')} dinners={others(plan.rest)} show={all.length - plan.rest.length < 4 ? 6 : 0} onOpen={setOpen} />

          {plan.yesterday.map((m) => (
            <p key={m.id} className="footnote yesterday">
              <span className="grow">{L(`Ayer: ${lower(m.es)}. Por eso hoy no sale.`, `Yesterday: ${lower(m.en)}. That's why it isn't here today.`)}</span>
              <button className="link" onClick={() => notCooked(m)}>{L('No lo hicimos', "We didn't")}</button>
            </p>
          ))}
        </>
      )}
      <p className="footnote">{L('Lo que hay en casa es un cálculo por tus compras: cuándo fueron, cuánto dura cada cosa y cada cuánto la compras.', "What's at home is a guess from your trips: when they were, how long things last and how often you buy them.")}</p>

      {opened && (
        <Sheet title={<><span aria-hidden="true">{opened.meal.emoji}</span> {L(opened.meal.es, opened.meal.en)}</>} onClose={() => setOpen(null)}>
          <Facts meal={opened.meal} now={now} />
          <DinnerBody dinner={opened} home={home} now={now} onCook={() => cook(opened.meal)} />
        </Sheet>
      )}
    </Sheet>
  );
}

function Facts({ meal, now }: { meal: Meal; now: number }) {
  const L = useL();
  return (
    <p className="sub dish-facts">
      <Clock size={15} /> {time(meal.minutes!)}
      {isInSeason(meal, new Date(now).getMonth() + 1) && <span className="badge season">{L('De temporada', 'In season')}</span>}
    </p>
  );
}

/** A few dinners at a time, or none until asked: with thirty of them, nobody gets to the end. */
function Group({ title, dinners, show, onOpen }: { title: string; dinners: Dinner[]; show: number; onOpen: (id: string) => void }) {
  const L = useL();
  const [more, setMore] = useState(false);
  const some = more ? dinners : dinners.slice(0, show);
  const left = dinners.length - some.length;
  if (!dinners.length) return null;
  return (
    <section className="group">
      {show ? <h3 className="group-title">{title} <span>{dinners.length}</span></h3> : (
        <button className="group-title group-toggle" onClick={() => setMore(!more)} aria-expanded={more}>{title} <span>{dinners.length}</span> <ChevronDown size={18} className={more ? 'flip' : ''} /></button>
      )}
      {some.length > 0 && <div className="card list">{some.map((d) => <DinnerRow key={d.meal.id} dinner={d} onOpen={() => onOpen(d.meal.id)} />)}</div>}
      {show > 0 && left > 0 && <button className="btn btn-outline wide" onClick={() => setMore(true)}>{L(`Ver ${left} más`, `See ${left} more`)}</button>}
    </section>
  );
}

/** A dinner in a few lines: what's missing, what to go and check, what there is. And one tap for what's missing. */
function DinnerRow({ dinner: { meal, needs, missing, maybe }, onOpen }: { dinner: Dinner; onOpen: () => void }) {
  const L = useL();
  const add = useAdd();
  const buy = toBuy(needs);
  const coming = missing.filter((n) => n.listed);
  const there = needs.filter((n) => n.status === 'there' && !n.staple);
  return (
    <div className="row dish-row">
      <button className="dish-open" onClick={onOpen} aria-haspopup="dialog">
        <span className="plate" aria-hidden="true">{meal.emoji}</span>
        <span className="row-main">
          <span className="row-name">{L(meal.es, meal.en)}</span>
          {buy.length > 0 && <span className="dish-line">{buy.length > 1 ? L('Faltan', 'Missing') : L('Falta', 'Missing')}: {names(buy, L)}</span>}
          {coming.length > 0 && <span className="dish-line">{L('Ya en la lista', 'On the list')}: {names(coming, L)}</span>}
          {maybe.length > 0 && <span className="dish-line">{L('Revisa si queda', 'Check for')}: {names(maybe, L)}</span>}
          <span className="hint clip">{time(meal.minutes!)}{there.length > 0 && <> · {L('Quizá hay', 'Probably have')}: {names(there, L)}</>}</span>
        </span>
      </button>
      {buy.length > 0
        ? <button className="btn btn-outline btn-sm" onClick={() => add(meal, buy)} aria-label={L(`Agregar a la lista: ${names(buy, L)}`, `Add to the list: ${names(buy, L)}`)}><Plus size={16} /> {buy.length}</button>
        : <ChevronRight size={18} className="muted" />}
    </div>
  );
}

/** What there is, what may have run out and what's missing, each a tap away from being put right. Then, what to do about it. */
function DinnerBody({ dinner: { meal, needs, missing, maybe }, home, now, onCook }: { dinner: Dinner; home: Map<string, Stock>; now: number; onCook: () => void }) {
  const L = useL();
  const { people } = usePrefs();
  const add = useAdd();
  const buy = toBuy(needs);
  const coming = missing.filter((n) => n.listed);
  const there = needs.filter((n) => n.status === 'there');
  const soon = there.filter((n) => n.stock?.soon);
  const since = [...new Set(soon.map((n) => ago(n.stock!.at, now, L)))];

  const noted = (text: string, undo: () => void) => toast(text, { action: { label: L('Deshacer', 'Undo'), run: undo } });
  const out = (n: Need) => {
    const food = meetsIt(n)!;
    noted(L(`Anotado: ya no hay ${lower(food.name)}`, `Noted: we're out of ${lower(food.name)}`), sayOut(food.id, home));
  };
  const has = (n: Need) => noted(L(`Anotado: sí hay ${lower(n.food!.name)}`, `Noted: we have ${lower(n.food!.name)}`), sayHas(n.food!.id, home));

  return (
    <>
      {soon.length > 0 && <p className="dish-soon">{L('Usar pronto', 'Use soon')}: {names(soon, L)}{since.length === 1 && L(`, de ${since[0]}`, `, from ${since[0]}`)}</p>}
      {missing.length > 0 && (
        <Bits title={buy.length + coming.length > 1 ? L('Faltan', 'Missing') : L('Falta', 'Missing')}>
          {buy.map((n) => <button key={n.name} className="bit bit-off" onClick={() => has(n)} aria-label={L(`${n.name}, falta. Toca si sí hay`, `${n.name}, missing. Tap if you have it`)}>{n.name}{n.qty > 1 && ` ×${n.qty}`}</button>)}
          {coming.map((n) => <button key={n.name} className="bit bit-off" onClick={() => has(n)} aria-label={L(`${n.name}, ya en la lista. Toca si sí hay`, `${n.name}, on the list. Tap if you have it`)}>{n.name} <i>{L('en la lista', 'on the list')}</i></button>)}
        </Bits>
      )}
      {maybe.length > 0 && (
        <div className="bits-group">
          <h4 className="label">{L('Quizá ya se acabó', 'May have run out')}</h4>
          {maybe.map((n) => <Left key={n.name} name={n.name + instead(n)} why={n.stock ? because(n.stock, now, L) : L('Está en la lista', "It's on the list")} onYes={() => has(n)} onNo={() => out(n)} />)}
        </div>
      )}
      {there.length > 0 && (
        <Bits title={L('Parece que hay', 'Probably there')}>
          {there.map((n) => n.stock?.why === 'cart'
            ? <span key={n.name} className="bit"><ShoppingCart size={14} /> {n.name} <i>{L('en el carrito', 'in the cart')}</i></span>
            : <button key={n.name} className="bit" onClick={() => out(n)} aria-label={L(`${n.name}, parece que hay. Toca si ya no hay`, `${n.name}, probably there. Tap if you're out`)}><Check size={14} strokeWidth={3} /> {n.name}{instead(n)}</button>)}
        </Bits>
      )}
      <p className="footnote">{L('¿Algo no es así? Tócalo para corregirlo.', 'Something not right? Tap it to correct it.')}</p>

      {buy.length > 0 && (
        <div className="people">
          <span className="grow">{L('¿Para cuántos?', 'For how many?')}</span>
          <Qty value={people} onChange={(n) => setPrefs({ people: Math.min(20, n) })} />
        </div>
      )}
      <div className="btn-row dish-do">
        {buy.length > 0 && <button className="btn btn-primary" onClick={() => add(meal, buy)}><Plus size={20} /> {buy.length === 1 ? L('Agregar lo que falta', "Add what's missing") : L(`Agregar las ${buy.length} cosas`, `Add ${buy.length} things`)}</button>}
        <button className={'btn ' + (missing.length ? 'btn-outline' : 'btn-primary')} onClick={onCook}><CookingPot size={20} /> {L('Ya lo cocinamos', 'We cooked this')}</button>
      </div>
      {buy.length === 0 && coming.length > 0 && <p className="hint center">{L('Lo que falta ya está en la lista.', "What's missing is on the list already.")}</p>}
    </>
  );
}

function Bits({ title, children }: { title: string; children: ReactNode }) {
  return <div className="bits-group"><h4 className="label">{title}</h4><div className="bits">{children}</div></div>;
}

/** What's standing in for it, when that isn't obvious: "Tortillas de maíz (maseca)". */
export function instead(need: Need): string {
  const food = meetsIt(need);
  return food && food !== need.food && !need.name.startsWith(food.name) ? ` (${lower(food.name)})` : '';
}

/** The one question a guess can't answer. */
function Left({ name, why, onYes, onNo }: { name: string; why: string; onYes: () => void; onNo: () => void }) {
  const L = useL();
  return (
    <div className="left">
      <span className="row-main"><b>{name}</b><span className="hint">{why}</span></span>
      <span>{L('¿Queda?', 'Any left?')}</span>
      <button className="btn btn-outline btn-sm" onClick={onYes} aria-label={L(`Sí queda: ${name}`, `Yes, there's some left: ${name}`)}>{L('Sí', 'Yes')}</button>
      <button className="btn btn-outline btn-sm" onClick={onNo} aria-label={L(`Ya no queda: ${name}`, `No, none left: ${name}`)}>{L('No', 'No')}</button>
    </div>
  );
}

/** Puts on the list only what a dinner is missing, says so, and can take it back. */
function useAdd() {
  const L = useL();
  return (meal: Meal, needs: Need[]) => {
    const added = addFor(needs, forMeal(meal, L));
    toast(needs.length > 3 ? L(`${needs.length} cosas a la lista`, `${needs.length} things on the list`) : L(`A la lista: ${names(needs, L)}`, `On the list: ${names(needs, L)}`),
      { tone: 'ok', action: { label: L('Deshacer', 'Undo'), run: () => undoAdd(added) } });
  };
}

/** Dinner is done, and what was fresh counts as used. That's a guess too, so whatever is left can be said right here. */
function Cooked({ meal, home, now, onUndo }: { meal: Meal; home: Map<string, Stock>; now: number; onUndo: () => void }) {
  const L = useL();
  const [used] = useState(() => shelf(home, now).filter((s) => s.why === 'cooked' && s.meal?.id === meal.id).map((s) => s.food));
  return (
    <section className="card dish">
      <div className="dish-head">
        <span className="plate plate-big" aria-hidden="true">{meal.emoji}</span>
        <div className="grow">
          <h2>{L('¡Buen provecho!', 'Enjoy!')}</h2>
          <p className="sub">{L(`Hoy: ${lower(meal.es)}.`, `Tonight: ${lower(meal.en)}.`)}</p>
        </div>
      </div>
      {used.length > 0 && (
        <>
          <p>{L('Esto se cuenta como usado. Toca lo que haya quedado:', 'This counts as used up. Tap whatever is left:')}</p>
          <Ask foods={used} home={home} />
        </>
      )}
      <button className="btn btn-outline wide" onClick={onUndo}>{L('Al final no lo hicimos', "We didn't after all")}</button>
    </section>
  );
}

// ---------- what's at home ----------

/** Everything the dinners could be made of, by how sure it is, with one tap to put each thing right. */
function AtHome({ home, ask, now }: { home: Map<string, Stock>; ask: Food[]; now: number }) {
  const L = useL();
  const onList = useCollection('items').map((i) => i.name);
  // As it was when it was opened: rows that rearrange themselves are how the wrong one gets tapped.
  const [was] = useState(() => {
    const aisle = CATEGORIES.map((c) => c.id);
    return shelf(home, now).sort((a, b) => aisle.indexOf(a.category) - aisle.indexOf(b.category) || a.name.localeCompare(b.name));
  });
  const [undo, setUndo] = useState<Record<string, () => void>>({});
  const say = (id: string, take: () => void) => setUndo((u) => ({ ...u, [id]: () => { take(); setUndo(({ [id]: _, ...rest }) => rest); } }));
  const has = (id: string) => say(id, sayHas(id, home));
  const out = (id: string) => say(id, sayOut(id, home));
  const groups: [string, Stock[]][] = [
    [L('Quizá ya se acabó', 'May have run out'), was.filter((s) => s.status === 'maybe')],
    [L('Mejor usar pronto', 'Best used soon'), was.filter((s) => s.soon)],
    [L('Parece que hay', 'Probably there'), was.filter((s) => s.status === 'there' && !s.soon)],
    [L('Se acabó hace poco', 'Ran out lately'), was.filter((s) => s.status === 'gone' && s.why !== 'bought' && daysAgo(s.at, now) <= 7)],
  ];
  return (
    <>
      {groups.map(([title, stocks]) => stocks.length > 0 && (
        <section key={title} className="group">
          <h3 className="group-title">{title} <span>{stocks.length}</span></h3>
          <div className="card list">
            {stocks.map((then) => {
              const { id } = then.food;
              const s = home.get(id) ?? then;
              return (
                <div key={id} className="row">
                  <AisleIcon id={s.category} size={2} />
                  <div className="row-main">
                    <div className="row-name">{s.name}</div>
                    <div className="row-meta">{because(s, now, L)}</div>
                  </div>
                  {s.status === 'gone' && (isListed(s.name, onList)
                    ? <span className="on-list" role="img" aria-label={L('En la lista', 'On the list')}><Check size={20} strokeWidth={3} /></span>
                    : <button className="icon-btn add" onClick={() => addItem(s.name, { qty: s.qty, category: s.category })} aria-label={L(`Agregar a la lista: ${s.name}`, `Add to the list: ${s.name}`)}><Plus size={20} /></button>)}
                  {undo[id] ? <button className="link" onClick={undo[id]}>{L('Deshacer', 'Undo')}</button>
                    : then.why === 'cart' ? null
                    : (
                      <>
                        {then.status !== 'there' && <button className="btn btn-outline btn-sm" onClick={() => has(id)} aria-label={L(`Sí hay ${lower(s.name)}`, `We have ${lower(s.name)}`)}>{L('Sí hay', 'We have it')}</button>}
                        {then.status !== 'gone' && <button className="btn btn-outline btn-sm" onClick={() => out(id)} aria-label={L(`Ya no hay ${lower(s.name)}`, `We're out of ${lower(s.name)}`)}>{then.status === 'maybe' ? L('No', 'No') : L('Ya no hay', "We're out")}</button>}
                      </>
                    )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
      {ask.length > 0 && (
        <section className="card">
          <h2>{L('¿Hay algo de esto?', 'Is there any of this?')}</h2>
          <p className="sub">{L('No sale en tus compras recientes, y con eso habría más cenas.', "It isn't in your latest trips, and with it there would be more dinners.")}</p>
          <Ask foods={ask} home={home} />
        </section>
      )}
    </>
  );
}

/** Things to tick when they're at home. They stay in place, so several can be ticked in a row. */
function Ask({ foods, home }: { foods: Food[]; home: Map<string, Stock> }) {
  return (
    <div className="chips">
      {foods.map((f) => {
        const on = home.get(f.id)?.status === 'there';
        return (
          <button key={f.id} role="checkbox" aria-checked={on} className={'chip' + (on ? ' chip-on' : '')} onClick={() => (on ? sayOut(f.id, home) : sayHas(f.id, home))}>
            {on ? <Check size={16} strokeWidth={3} /> : <Circle size={16} />} {f.name}
          </button>
        );
      })}
    </div>
  );
}
