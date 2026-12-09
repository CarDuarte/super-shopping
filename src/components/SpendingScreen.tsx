import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronRight, Repeat, Trash2, TrendingDown, TrendingUp, XCircle } from 'lucide-react';
import { repeatTrip } from '../lib/actions';
import { categoryDef, storeDef } from '../lib/catalog';
import { db, useCollection } from '../lib/db';
import { loadDemoData } from '../lib/demo';
import { dateLong, dateShort, money, moneyShort, monthLabel, pct, weekdayName } from '../lib/format';
import { useL } from '../lib/i18n';
import {
  budgetStatus, busiestWeekday, byCategory, byMonth, byPerson, byStore, inRange, periodRange, personalInflation,
  priceChanges, summarize, topProducts, type Period, type PriceChange,
} from '../lib/insights';
import { usePrefs } from '../lib/prefs';
import type { CategoryId, Trip } from '../lib/types';
import { Empty, PriceInput, Sheet, StoreDot, toast } from './ui';

export function SpendingScreen() {
  const L = useL();
  const prefs = usePrefs();
  const trips = useCollection('trips');
  const settings = useCollection('meta').find((m) => m.id === 'settings');
  const [period, setPeriod] = useState<Period>('month');
  const [openTrip, setOpenTrip] = useState<string | null>(null);
  const [openCat, setOpenCat] = useState<CategoryId | null>(null);
  const [showAll, setShowAll] = useState(false);
  const now = useMemo(() => Date.now(), [trips]); // eslint-disable-line react-hooks/exhaustive-deps

  const range = periodRange(period, now);
  const cur = useMemo(() => inRange(trips, range.from, range.to), [trips, range.from, range.to]);
  const sum = useMemo(() => summarize(trips, period, now), [trips, period, now]);
  const months = useMemo(() => byMonth(trips, 6, now), [trips, now]);
  const cats = useMemo(() => byCategory(cur), [cur]);
  const stores = useMemo(() => byStore(cur), [cur]);
  const top = useMemo(() => topProducts(cur, 8), [cur]);
  const changes = useMemo(() => priceChanges(trips), [trips]);
  const inflation = useMemo(() => personalInflation(changes), [changes]);
  const people = useMemo(() => byPerson(cur), [cur]);
  const weekday = useMemo(() => busiestWeekday(trips), [trips]);
  const history = useMemo(() => [...trips].sort((a, b) => b.date - a.date), [trips]);
  const budget = settings?.monthlyBudget ? budgetStatus(trips, settings.monthlyBudget, now) : null;

  if (!trips.length) {
    return (
      <div className="screen">
        <Empty emoji="📊" title={L('Aún no hay compras guardadas', 'No trips saved yet')}>
          {L('Cuando termines una compra desde la lista, aquí verás en qué se va el dinero, por tienda, por pasillo y por producto.',
            "Once you finish a trip from the list, this is where you'll see where the money goes: by store, by aisle and by product.")}
        </Empty>
        <button className="btn btn-outline wide" onClick={() => loadDemoData([prefs.name || 'Yo', 'Pareja'])}>
          {L('Ver un ejemplo con datos de muestra', 'See an example with sample data')}
        </button>
      </div>
    );
  }

  const periodNames: [Period, string][] = [
    ['month', L('Este mes', 'This month')], ['3m', L('3 meses', '3 months')], ['year', L('Este año', 'This year')], ['all', L('Todo', 'All time')],
  ];
  const prevLabel = period === 'month' ? L('que a esta altura del mes pasado', 'than at this point last month')
    : period === '3m' ? L('que los 3 meses anteriores', 'than the 3 months before')
    : L('que a esta altura del año pasado', 'than at this point last year');
  const catMax = Math.max(1, ...cats.map((c) => c.total));
  const storeMax = Math.max(1, ...stores.map((s) => s.total));
  const trip = trips.find((t) => t.id === openTrip);

  return (
    <div className="screen viz-root">
      {trips.some((t) => t.demo) && (
        <div className="notice">{L('Estás viendo datos de muestra. Puedes quitarlos en Ajustes.', "You're looking at sample data. You can remove it in Settings.")}</div>
      )}
      <div className="chips chips-scroll" role="radiogroup" aria-label={L('Periodo', 'Period')}>
        {periodNames.map(([id, name]) => (
          <button key={id} role="radio" aria-checked={period === id} className={'chip' + (period === id ? ' chip-on' : '')} onClick={() => setPeriod(id)}>{name}</button>
        ))}
      </div>

      <section className="card hero">
        <div className="label">{L('Gastado', 'Spent')}</div>
        <div className="hero-number">{money(sum.total)}</div>
        {sum.delta !== null && (
          <div className="delta">
            {sum.delta > 0.005 ? <TrendingUp size={16} /> : sum.delta < -0.005 ? <TrendingDown size={16} /> : null}
            <b>{pct(Math.abs(sum.delta))} {sum.delta > 0.005 ? L('más', 'more') : sum.delta < -0.005 ? L('menos', 'less') : ''}</b> {prevLabel} ({money(sum.prevTotal, 0)})
          </div>
        )}
        <div className="tiles">
          <div><b>{sum.trips}</b><span>{L('compras', 'trips')}</span></div>
          <div><b>{money(sum.avgTrip, 0)}</b><span>{L('por compra', 'per trip')}</span></div>
          <div><b>{sum.items}</b><span>{L('productos', 'items')}</span></div>
        </div>
      </section>

      <section className="card">
        <h2>{L('Presupuesto del mes', 'Monthly budget')}</h2>
        {budget ? (
          <>
            <div className="meter big" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((budget.spent / budget.budget) * 100)}>
              <div className={'meter-fill ' + (budget.level === 'critical' ? 'crit' : budget.level === 'warning' ? 'warn' : '')} style={{ width: Math.min(100, (budget.spent / budget.budget) * 100) + '%' }} />
              <i className="meter-mark" style={{ left: budget.monthProgress * 100 + '%' }} title={L('Hoy', 'Today')} />
            </div>
            <div className="budget-line">
              <span>{money(budget.spent, 0)} {L('de', 'of')} {money(budget.budget, 0)}</span>
              <span>{budget.left >= 0 ? L(`quedan ${money(budget.left, 0)}`, `${money(budget.left, 0)} left`) : L(`excedido ${money(-budget.left, 0)}`, `over by ${money(-budget.left, 0)}`)}</span>
            </div>
            <div className={'status ' + budget.level}>
              {budget.level === 'good' ? <CheckCircle2 size={18} /> : budget.level === 'warning' ? <AlertTriangle size={18} /> : <XCircle size={18} />}
              {budget.level === 'good' && L(`Vas bien. A este ritmo cerrarías el mes en ${money(budget.projected, 0)}.`, `On track. At this pace the month ends at ${money(budget.projected, 0)}.`)}
              {budget.level === 'warning' && L(`Cuidado: a este ritmo cerrarías el mes en ${money(budget.projected, 0)}.`, `Careful: at this pace the month ends at ${money(budget.projected, 0)}.`)}
              {budget.level === 'critical' && L('Ya se pasó el presupuesto de este mes.', "This month's budget is already spent.")}
            </div>
          </>
        ) : (
          <label className="inline-field">
            {L('Pon un presupuesto mensual para ver cómo vas:', 'Set a monthly budget to see how you are doing:')}
            <PriceInput value={undefined} placeholder="12000" onCommit={(v) => v && void db.set('meta', { id: 'settings', ...settings, monthlyBudget: v })} ariaLabel={L('Presupuesto mensual', 'Monthly budget')} />
          </label>
        )}
      </section>

      <section className="card">
        <h2>{L('Gasto por mes', 'Spending by month')}</h2>
        <MonthBars data={months} />
      </section>

      {cats.length > 0 && (
        <section className="card">
          <h2>{L('¿En qué se va el dinero?', 'Where does the money go?')}</h2>
          <p className="sub">{L(`${categoryDef(cats[0].id).emoji} ${categoryDef(cats[0].id).es} es lo que más pesa: ${pct(cats[0].share)} del gasto.`, `${categoryDef(cats[0].id).emoji} ${categoryDef(cats[0].id).en} weighs the most: ${pct(cats[0].share)} of spending.`)}</p>
          <div className="hbars">
            {cats.map((c) => (
              <button className="hbar" key={c.id} onClick={() => setOpenCat(c.id)}>
                <div className="hbar-label">{categoryDef(c.id).emoji} {L(categoryDef(c.id).es, categoryDef(c.id).en)}</div>
                <div className="hbar-track"><div className="hbar-fill" style={{ width: (c.total / catMax) * 100 + '%' }} /></div>
                <div className="hbar-value">{money(c.total, 0)} <i>{pct(c.share)}</i></div>
              </button>
            ))}
          </div>
        </section>
      )}

      {stores.length > 0 && (
        <section className="card">
          <h2>{L('Por tienda', 'By store')}</h2>
          <div className="hbars">
            {stores.map((s) => (
              <div className="hbar" key={s.store}>
                <div className="hbar-label"><StoreDot store={s.store} size={18} /> {s.store === 'other' ? L('Otro', 'Other') : storeDef(s.store).name} <i>· {s.trips} {L(s.trips === 1 ? 'compra' : 'compras', s.trips === 1 ? 'trip' : 'trips')}</i></div>
                <div className="hbar-track"><div className="hbar-fill" style={{ width: (s.total / storeMax) * 100 + '%' }} /></div>
                <div className="hbar-value">{money(s.total, 0)} <i>{pct(s.share)}</i></div>
              </div>
            ))}
          </div>
        </section>
      )}

      {top.length > 0 && (
        <section className="card">
          <h2>{L('En lo que más gastas', 'What you spend the most on')}</h2>
          <table className="table">
            <thead><tr><th>{L('Producto', 'Product')}</th><th className="num">{L('Veces', 'Times')}</th><th className="num">{L('Prom.', 'Avg.')}</th><th className="num">Total</th></tr></thead>
            <tbody>
              {top.map((p, i) => (
                <tr key={p.key}><td><span className="rank">{i + 1}</span> {p.name}</td><td className="num">{p.times}</td><td className="num">{p.avgPrice.toFixed(2)}</td><td className="num"><b>{money(p.total, 0)}</b></td></tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {changes.length > 0 && (
        <section className="card">
          <h2>{L('Tu inflación personal', 'Your personal inflation')}</h2>
          {inflation !== null && (
            <p className="sub">
              {Math.abs(inflation) < 0.005
                ? L('Lo que compras seguido cuesta prácticamente lo mismo que la primera vez.', 'What you buy regularly costs about the same as the first time.')
                : L(`Lo que compras seguido cuesta en promedio ${pct(Math.abs(inflation))} ${inflation > 0 ? 'más' : 'menos'} que la primera vez que lo registraste.`,
                    `What you buy regularly costs on average ${pct(Math.abs(inflation))} ${inflation > 0 ? 'more' : 'less'} than when you first logged it.`)}
            </p>
          )}
          <div className="changes">
            {changes.slice(0, 6).map((c) => <ChangeRow key={c.key} c={c} />)}
          </div>
        </section>
      )}

      {(people.length > 1 || weekday !== null) && (
        <section className="card">
          <h2>{L('Datos curiosos', 'Fun facts')}</h2>
          {weekday !== null && <p className="sub">📅 {L(`Su día favorito para ir al súper es el ${weekdayName(weekday)}.`, `Your favourite day for groceries is ${weekdayName(weekday)}.`)}</p>}
          {people.length > 1 && (
            <>
              <p className="sub">✍️ {L('Quién agrega más cosas a la lista:', 'Who adds the most to the list:')}</p>
              <div className="hbars">
                {people.map((p) => (
                  <div className="hbar" key={p.name}>
                    <div className="hbar-label">{p.name}</div>
                    <div className="hbar-track"><div className="hbar-fill" style={{ width: p.share * 100 + '%' }} /></div>
                    <div className="hbar-value">{p.items} <i>{pct(p.share)}</i></div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      <section className="group">
        <h2 className="group-title">{L('Historial de compras', 'Trip history')} <span>{history.length}</span></h2>
        <div className="card list">
          {(showAll ? history : history.slice(0, 6)).map((t) => (
            <button className="row row-btn" key={t.id} onClick={() => setOpenTrip(t.id)}>
              <StoreDot store={t.store} size={30} />
              <div className="row-main">
                <div className="row-name">{t.store === 'other' ? L('Otro', 'Other') : storeDef(t.store).name}</div>
                <div className="row-meta"><span>{dateShort(t.date)} · {t.items.length} {L('productos', 'items')}</span></div>
              </div>
              <b>{money(t.total)}</b>
              <ChevronRight size={18} className="muted" />
            </button>
          ))}
        </div>
        {history.length > 6 && !showAll && <button className="link center" onClick={() => setShowAll(true)}>{L(`Ver las ${history.length}`, `Show all ${history.length}`)}</button>}
      </section>

      {trip && <TripSheet trip={trip} onClose={() => setOpenTrip(null)} />}
      {openCat && <CategorySheet id={openCat} trips={cur} onClose={() => setOpenCat(null)} />}
    </div>
  );
}

/** Six months of spending. One series, so one colour; tap a bar to read its value. */
function MonthBars({ data }: { data: { key: string; start: number; total: number; trips: number }[] }) {
  const L = useL();
  const [sel, setSel] = useState(data.length - 1);
  const W = 320, H = 170, top = 26, bottom = 24, left = 4, right = 4;
  const max = Math.max(1, ...data.map((d) => d.total));
  // A round number at or above the tallest bar, for a clean top gridline.
  const step = Math.pow(10, Math.floor(Math.log10(max)));
  const ceil = Math.ceil(max / (step / 2)) * (step / 2);
  const plotH = H - top - bottom;
  const slot = (W - left - right) / data.length;
  const barW = Math.min(30, slot * 0.56);
  const y = (v: number) => top + plotH - (v / ceil) * plotH;
  const d = data[sel];
  return (
    <figure className="chart">
      <figcaption className="chart-readout" aria-live="polite">
        <b>{money(d.total, 0)}</b> <span>{monthLabel(d.start, true)} · {d.trips} {L(d.trips === 1 ? 'compra' : 'compras', d.trips === 1 ? 'trip' : 'trips')}</span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={L('Gasto por mes, últimos 6 meses', 'Spending by month, last 6 months')}>
        {[0.5, 1].map((f) => (
          <g key={f}>
            <line className="grid" x1={left} x2={W - right} y1={y(ceil * f)} y2={y(ceil * f)} />
            <text className="tick" x={W - right} y={y(ceil * f) - 4} textAnchor="end">{moneyShort(ceil * f)}</text>
          </g>
        ))}
        <line className="axis" x1={left} x2={W - right} y1={y(0)} y2={y(0)} />
        {data.map((m, i) => {
          const x = left + slot * i + (slot - barW) / 2;
          const h = Math.max(m.total > 0 ? 2 : 0, y(0) - y(m.total));
          const r = Math.min(4, h);
          return (
            <g key={m.key} onClick={() => setSel(i)} className="bar-hit">
              <rect x={left + slot * i} y={top} width={slot} height={plotH + bottom} fill="transparent" />
              {h > 0 && (
                <path className={'bar' + (i === sel ? ' sel' : '')} d={`M${x},${y(0)} V${y(0) - h + r} Q${x},${y(0) - h} ${x + r},${y(0) - h} H${x + barW - r} Q${x + barW},${y(0) - h} ${x + barW},${y(0) - h + r} V${y(0)} Z`} />
              )}
              <text className={'xlabel' + (i === sel ? ' sel' : '')} x={left + slot * i + slot / 2} y={H - 6} textAnchor="middle">{monthLabel(m.start)}</text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

function ChangeRow({ c }: { c: PriceChange }) {
  const up = c.pct > 0.005;
  const down = c.pct < -0.005;
  const W = 64, H = 22;
  const prices = c.points.map((p) => p.price);
  const lo = Math.min(...prices), hi = Math.max(...prices);
  const pts = c.points.map((p, i) => `${(i / (c.points.length - 1)) * (W - 4) + 2},${hi === lo ? H / 2 : H - 3 - ((p.price - lo) / (hi - lo)) * (H - 6)}`).join(' ');
  return (
    <div className="change">
      <div className="grow">
        <div className="row-name small">{c.name}</div>
        <div className="hint">{money(c.first)} → {money(c.last)} · {dateShort(c.firstAt)} – {dateShort(c.lastAt)}</div>
      </div>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true"><polyline className="spark" points={pts} /></svg>
      <span className={'delta-pill' + (up ? ' up' : down ? ' down' : '')}>
        {up ? <TrendingUp size={14} /> : down ? <TrendingDown size={14} /> : null} {pct(c.pct, true)}
      </span>
    </div>
  );
}

function CategorySheet({ id, trips, onClose }: { id: CategoryId; trips: Trip[]; onClose: () => void }) {
  const L = useL();
  const cat = categoryDef(id);
  const only = useMemo(() => trips.map((t) => ({ ...t, items: t.items.filter((i) => i.category === id), total: t.items.filter((i) => i.category === id).reduce((s, i) => s + i.price * i.qty, 0) })).filter((t) => t.items.length), [trips, id]);
  const top = topProducts(only, 20);
  const total = top.reduce((s, p) => s + p.total, 0);
  return (
    <Sheet title={`${cat.emoji} ${L(cat.es, cat.en)}`} onClose={onClose}>
      <p className="lead">{money(total)} {L(`en ${only.length} compras`, `across ${only.length} trips`)}</p>
      <table className="table">
        <thead><tr><th>{L('Producto', 'Product')}</th><th className="num">{L('Veces', 'Times')}</th><th className="num">Total</th></tr></thead>
        <tbody>{top.map((p) => <tr key={p.key}><td>{p.name}</td><td className="num">{p.times}</td><td className="num"><b>{money(p.total, 0)}</b></td></tr>)}</tbody>
      </table>
    </Sheet>
  );
}

function TripSheet({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const L = useL();
  const sum = trip.items.reduce((s, i) => s + i.price * i.qty, 0);
  return (
    <Sheet title={<><StoreDot store={trip.store} /> {trip.store === 'other' ? L('Otro', 'Other') : storeDef(trip.store).name}</>} onClose={onClose}>
      <p className="lead">{dateLong(trip.date)}{trip.by && trip.by !== '—' ? ` · ${trip.by}` : ''}</p>
      <table className="table">
        <tbody>
          {trip.items.map((i, idx) => (
            <tr key={idx}><td>{categoryDef(i.category).emoji} {i.name}{i.qty > 1 ? ` ×${i.qty}` : ''}</td><td className="num">{(i.price * i.qty).toFixed(2)}</td></tr>
          ))}
        </tbody>
        <tfoot>
          {Math.abs(sum - trip.total) > 0.005 && <tr><td>{L('Suma de productos', 'Sum of items')}</td><td className="num">{sum.toFixed(2)}</td></tr>}
          <tr><td><b>{L('Total pagado', 'Total paid')}</b></td><td className="num"><b>{money(trip.total)}</b></td></tr>
        </tfoot>
      </table>
      <button className="btn btn-outline wide" onClick={() => { repeatTrip(trip); onClose(); toast(L('Productos agregados a la lista', 'Items added to the list'), { tone: 'ok' }); }}>
        <Repeat size={18} /> {L('Volver a poner en la lista', 'Put these back on the list')}
      </button>
      <button className="btn btn-danger-text wide" onClick={() => { void db.remove('trips', trip.id); onClose(); toast(L('Compra eliminada', 'Trip deleted'), { action: { label: L('Deshacer', 'Undo'), run: () => void db.set('trips', trip) } }); }}>
        <Trash2 size={18} /> {L('Eliminar esta compra', 'Delete this trip')}
      </button>
    </Sheet>
  );
}
