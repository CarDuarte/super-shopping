import { useMemo, useRef, useState } from 'react';
import { Check, ClipboardPaste, Plus, Sparkles } from 'lucide-react';
import { addFor, addItem, addText, undoAdd, type Added } from '../lib/actions';
import { categorize, categoryDef } from '../lib/catalog';
import { useCollection } from '../lib/db';
import { money } from '../lib/format';
import { useL, type Tr } from '../lib/i18n';
import { knownNames, usualsDue } from '../lib/insights';
import { needsOf, toBuy, type Need, type Stock } from '../lib/kitchen';
import { normalize, parseEntry } from '../lib/match';
import { isInSeason, mealsFor, type Meal } from '../lib/meals';
import { setPrefs, usePrefs } from '../lib/prefs';
import type { Item } from '../lib/types';
import { AisleIcon, Pot } from './art';
import { because, forMeal, instead, useHome } from './DinnerSheet';
import { Qty, Sheet, toast } from './ui';

/** Everything there is to put things on the list with: typing, pasting, what's due, meals, and what's always bought. */
export function AddSheet({ onClose, onDinner }: { onClose: () => void; onDinner: () => void }) {
  const L = useL();
  const { people } = usePrefs();
  const items = useCollection('items');
  const trips = useCollection('trips');
  const field = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [last, setLast] = useState<Added | null>(null);
  const [meal, setMeal] = useState<Meal | null>(null);
  const [now] = useState(Date.now);
  const month = new Date(now).getMonth() + 1;
  const home = useHome(now);

  const names = useMemo(() => knownNames(trips), [trips]);
  const listed = useMemo(() => new Set(items.map((i) => normalize(i.name))), [items]);
  const due = useMemo(() => usualsDue(trips, items, now), [trips, items, now]);
  const often = names.filter((n) => n.times > 1 && !listed.has(normalize(n.name)) && !due.some((u) => normalize(u.name) === normalize(n.name))).slice(0, 12);
  const query = normalize(parseEntry(text).name);
  const matches = query.length < 2 ? [] : names.filter((n) => normalize(n.name).includes(query) && !listed.has(normalize(n.name))).slice(0, 5);

  const add = (raw: string) => {
    const result = addText(raw);
    if (!result.added.length && !result.more.length) {
      if (raw.trim()) toast(L('Ya estaba en la lista', 'It was on the list already'));
    } else setLast(result);
    setText('');
    field.current?.focus();
  };
  const addKnown = (name: string, extra: Partial<Item> = {}) => setLast({ added: [addItem(name, extra)], more: [] });

  return (
    <Sheet title={L('Agregar a la lista', 'Add to the list')} onClose={onClose} full>
      <form className="add-bar" onSubmit={(e) => { e.preventDefault(); add(text); }}>
        <input
          ref={field}
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            // A pasted message with one thing per line goes straight on the list.
            const pasted = e.clipboardData.getData('text');
            if (!/\S[\n\r]+\s*\S/.test(pasted)) return;
            e.preventDefault();
            add(pasted);
          }}
          placeholder={L('ej. 2 leche, huevos y pan', 'e.g. 2 leche, huevos y pan')}
          aria-label={L('Agregar producto', 'Add item')}
          enterKeyHint="done"
          autoComplete="off"
        />
        <button type="submit" className="btn btn-primary btn-square" aria-label={L('Agregar', 'Add')} disabled={!text.trim()}><Plus size={24} /></button>
      </form>

      {last && !text && (
        <div className="added" role="status">
          <Check size={18} strokeWidth={3} />
          <span className="grow">{describe(last, L)}</span>
          <button className="link" onClick={() => { undoAdd(last); setLast(null); }}>{L('Deshacer', 'Undo')}</button>
        </div>
      )}

      {text ? (
        <div className="suggest">
          {matches.map((n) => (
            <button key={n.name} onClick={() => { addKnown(n.name, { qty: parseEntry(text).qty }); setText(''); field.current?.focus(); }}>
              <AisleIcon id={n.category} size={2} />
              <span className="grow">{n.name}</span>
              {n.price > 0 && <span className="hint">{money(n.price)}</span>}
              <Plus size={18} />
            </button>
          ))}
          {query.length >= 2 && !text.includes(',') && (
            <button onClick={() => add(text)}>
              <AisleIcon id={categorize(query)} size={2} />
              <span className="grow">{L(`Agregar “${parseEntry(text).name}”`, `Add “${parseEntry(text).name}”`)} <span className="hint">{L(categoryDef(categorize(query)).es, categoryDef(categorize(query)).en)}</span></span>
              <Plus size={18} />
            </button>
          )}
        </div>
      ) : (
        <>
          {due.length > 0 && (
            <section className="add-group">
              <div className="add-head">
                <h3><Sparkles size={16} /> {L('Ya toca comprar', 'Due again')}</h3>
                {due.length > 1 && <button className="link" onClick={() => setLast({ added: due.map((u) => addItem(u.name, { qty: u.qty, category: u.category, ean: u.ean })), more: [] })}>{L(`Agregar las ${due.length}`, `Add all ${due.length}`)}</button>}
              </div>
              <div className="chips">
                {due.map((u) => (
                  <button key={u.name} className="chip" onClick={() => addKnown(u.name, { qty: u.qty, category: u.category, ean: u.ean })}>
                    <Plus size={15} /> {u.name}{u.qty > 1 ? ` ×${u.qty}` : ''}
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="add-group">
            <div className="add-head"><h3>{L('¿Qué vas a cocinar?', "What's cooking?")}</h3></div>
            <div className="meals">
              <button className="meal" onClick={onDinner}>
                <Pot />
                <b>{L('Con lo que hay en casa', "With what's at home")}</b>
                <span className="hint">{L('ideas para hoy', 'ideas for tonight')}</span>
              </button>
              {mealsFor(month).filter((m) => !m.quick).map((m) => {
                const left = toBuy(needsOf(m, people, home, items)).length;
                return (
                  <button key={m.id} className="meal" onClick={() => setMeal(m)}>
                    <span className="meal-emoji" aria-hidden="true">{m.emoji}</span>
                    <b>{L(m.es, m.en)}</b>
                    <span className="hint">{left ? L(`faltan ${left}`, `${left} to get`) : L('no falta nada', 'nothing to get')}</span>
                    {isInSeason(m, month) && <span className="badge season">{L('De temporada', 'In season')}</span>}
                  </button>
                );
              })}
            </div>
          </section>

          {often.length > 0 && (
            <section className="add-group">
              <div className="add-head"><h3>{L('Lo que más compras', 'What you buy most')}</h3></div>
              <div className="chips">
                {often.map((n) => <button key={n.name} className="chip" onClick={() => addKnown(n.name)}><AisleIcon id={n.category} size={1.35} bare /> {n.name}</button>)}
              </div>
            </section>
          )}

          <p className="footnote paste-tip"><ClipboardPaste size={16} /> {L('¿Te mandaron la lista en un mensaje? Pégala arriba y cada línea se agrega sola.', 'Got the list in a message? Paste it above and every line is added on its own.')}</p>
        </>
      )}

      {meal && <MealSheet meal={meal} home={home} now={now} onClose={() => setMeal(null)} onAdded={(added) => { setMeal(null); setLast(added); }} />}
    </Sheet>
  );
}

function describe({ added, more }: Added, L: Tr): string {
  if (more.length) return L(`${more[0].item.name}: ahora ${more[0].item.qty}`, `${more[0].item.name}: now ${more[0].item.qty}`);
  if (added.length > 1) return L(`${added.length} cosas agregadas`, `${added.length} things added`);
  const [one] = added;
  return `${one.name}${one.qty > 1 ? ` ×${one.qty}` : ''} · ${L(categoryDef(one.category).es, categoryDef(one.category).en)}`;
}

/** Why something isn't ticked: it's on the list already, or it's probably at home. */
function already(need: Need, now: number, L: Tr): string | null {
  if (need.listed) return L('Ya está en la lista', 'On the list already');
  // Oil that was bought months ago still counts as being there, but not because of that.
  if (need.status === 'there') return need.stock?.status === 'there' ? `${L('Parece que hay', 'Probably at home')}${instead(need)} · ${because(need.stock, now, L)}` : L('Seguro hay en casa', 'Probably at home');
  return need.status === 'maybe' ? `${L('Quizá ya se acabó', 'May have run out')} · ${because(need.stock, now, L)}` : null;
}

function MealSheet({ meal, home, now, onClose, onAdded }: { meal: Meal; home: Map<string, Stock>; now: number; onClose: () => void; onAdded: (added: Added) => void }) {
  const L = useL();
  const { people } = usePrefs();
  const items = useCollection('items');
  const all = needsOf(meal, people, home, items);
  // What's ticked starts out as what's missing; from there on it's whatever they say.
  const [ticked, setTicked] = useState(() => new Set(toBuy(all).map((i) => i.name)));
  const chosen = all.filter((i) => ticked.has(i.name));
  const toggle = (name: string) => setTicked((t) => { const next = new Set(t); if (!next.delete(name)) next.add(name); return next; });
  const save = () => onAdded(addFor(chosen, forMeal(meal, L)));

  return (
    <Sheet
      title={<><span aria-hidden="true">{meal.emoji}</span> {L(meal.es, meal.en)}</>}
      onClose={onClose}
      footer={<button className="btn btn-primary wide" onClick={save} disabled={!chosen.length}><Plus size={20} /> {chosen.length === 1 ? L('Agregar 1 cosa', 'Add 1 thing') : L(`Agregar ${chosen.length} cosas`, `Add ${chosen.length} things`)}</button>}
    >
      <div className="people">
        <span className="grow">{L('¿Para cuántos?', 'For how many?')}</span>
        <Qty value={people} onChange={(n) => setPrefs({ people: Math.min(20, n) })} />
      </div>
      <div className="card list">
        {all.map((i) => {
          const on = ticked.has(i.name);
          const why = already(i, now, L);
          return (
            <button key={i.name} className="row row-btn" role="checkbox" aria-checked={on} onClick={() => toggle(i.name)}>
              <span className={'check' + (on ? ' check-on' : '')}>{on && <Check size={18} strokeWidth={3.5} />}</span>
              <AisleIcon id={categorize(i.name)} size={2} />
              <span className="row-main">
                <span className="row-name">{i.name}{i.qty > 1 && <span className="times"> ×{i.qty}</span>}</span>
                {why && <span className="row-meta wrap">{why}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}
