import { TrendingDown, TrendingUp } from 'lucide-react';
import { storeDef } from '../lib/catalog';
import { useCollection } from '../lib/db';
import { dateLong, money, pct } from '../lib/format';
import { useL } from '../lib/i18n';
import { budgetStatus } from '../lib/insights';
import { recapTrip } from '../lib/memory';
import type { Trip } from '../lib/types';
import { useBack } from './ui';

/** The end of a trip: a receipt that prints itself, with what's worth knowing instead of every line. */
export function Receipt({ trip, budget, onClose, onSpending }: { trip: Trip; budget: number; onClose: () => void; onSpending: () => void }) {
  const L = useL();
  const trips = useCollection('trips');
  const settings = useCollection('meta').find((m) => m.id === 'settings');
  useBack(onClose);
  const recap = recapTrip(trip, trips);
  // A receipt entered for another month says nothing about this one.
  const thisMonth = new Date(trip.date).getMonth() === new Date().getMonth();
  const month = settings?.monthlyBudget && thisMonth ? budgetStatus(trips, settings.monthlyBudget, Date.now()) : null;
  const things = trip.items.reduce((s, i) => s + i.qty, 0);
  const diff = recap.versusUsual;
  const small = diff !== null && Math.abs(diff) < trip.total * 0.03;
  const kept = budget > 0 && trip.total <= budget;
  const store = trip.store === 'other' ? L('Otra tienda', 'Another store') : storeDef(trip.store).name;
  return (
    <div className="receipt-back" role="dialog" aria-modal="true" aria-label={L('Compra guardada', 'Trip saved')}>
      <div className="receipt-slot" aria-hidden="true" />
      <div className="receipt-window">
        <article className="receipt">
          <h2>{store}</h2>
          <p>{dateLong(trip.date)}</p>
          <hr />
          <dl>
            <div><dt>{L(`${things} artículos`, `${things} items`)}</dt><dd>{L(`${trip.items.length} productos`, `${trip.items.length} products`)}</dd></div>
            <div className="receipt-total"><dt>TOTAL</dt><dd>{money(trip.total)}</dd></div>
          </dl>
          <hr />
          <dl>
            {diff !== null && <div><dt>{L('Contra lo de siempre', 'Against the usual')}</dt><dd>{small ? L('casi igual', 'about the same') : diff > 0 ? L(`${money(diff, 0)} más`, `${money(diff, 0)} more`) : L(`${money(-diff, 0)} menos`, `${money(-diff, 0)} less`)}</dd></div>}
            {budget > 0 && <div><dt>{L('Presupuesto de hoy', "Today's budget")}</dt><dd>{kept ? L(`sobraron ${money(budget - trip.total, 0)}`, `${money(budget - trip.total, 0)} to spare`) : L(`${money(trip.total - budget, 0)} de más`, `${money(trip.total - budget, 0)} over`)}</dd></div>}
            {month && <div><dt>{L('Este mes', 'This month')}</dt><dd>{month.left >= 0 ? L(`quedan ${money(month.left, 0)}`, `${money(month.left, 0)} left`) : L(`${money(-month.left, 0)} de más`, `${money(-month.left, 0)} over`)}</dd></div>}
          </dl>
          {recap.up.length + recap.down.length > 0 && (
            <>
              <hr />
              <ul>
                {recap.up.slice(0, 3).map((i) => <li key={i.name}><TrendingUp size={14} /> <span>{i.name}</span> <b>{L(`subió ${pct(i.pct)}`, `up ${pct(i.pct)}`)}</b></li>)}
                {recap.down.slice(0, 3).map((i) => <li key={i.name}><TrendingDown size={14} /> <span>{i.name}</span> <b>{L(`bajó ${pct(-i.pct)}`, `down ${pct(-i.pct)}`)}</b></li>)}
              </ul>
            </>
          )}
          <hr />
          <p className="receipt-thanks">{kept ? L('¡Dentro del presupuesto!', 'Under budget!') : L('¡Compra guardada!', 'Trip saved!')}</p>
          <Barcode of={trip.id} />
        </article>
      </div>
      <div className="receipt-actions">
        <button className="btn btn-mango wide" onClick={onClose} autoFocus>{L('Listo', 'Done')}</button>
        <button className="btn btn-ghost wide" onClick={onSpending}>{L('Ver los gastos', 'See spending')}</button>
      </div>
    </div>
  );
}

/** Bars drawn from the trip's own id, so no two receipts are alike. */
function Barcode({ of }: { of: string }) {
  const bars: [number, number][] = [];
  let x = 0;
  let h = 7;
  for (let i = 0; x < 180; i++) {
    h = (h * 31 + of.charCodeAt(i % of.length)) % 9973;
    const width = 1 + (h % 3);
    bars.push([x, width]);
    x += width + 1 + ((h >> 3) % 3);
  }
  return <svg className="barcode" viewBox={`0 0 ${x} 34`} preserveAspectRatio="none" aria-hidden="true">{bars.map(([at, w]) => <rect key={at} x={at} width={w} height="34" />)}</svg>;
}
