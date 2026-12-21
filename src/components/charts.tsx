import { useRef, useState, type PointerEvent } from 'react';
import { dateShort, money, moneyShort, monthLabel } from '../lib/format';
import { useL } from '../lib/i18n';
import type { Pace } from '../lib/insights';
import type { PaidPrice } from '../lib/memory';

const W = 320;

/** The price of one thing over time, oldest to newest, with its first and last price written at the ends. */
export function PriceLine({ paid }: { paid: PaidPrice[] }) {
  const L = useL();
  const points = [...paid].reverse().slice(-12);
  if (points.length < 2) return null;
  const H = 74, top = 24, bottom = 20, side = 6;
  const prices = points.map((p) => p.price);
  const lo = Math.min(...prices), hi = Math.max(...prices);
  const from = points[0].at, span = points[points.length - 1].at - from || 1;
  const x = (p: PaidPrice) => side + ((p.at - from) / span) * (W - side * 2);
  const y = (p: PaidPrice) => (hi === lo ? (top + H - bottom) / 2 : H - bottom - ((p.price - lo) / (hi - lo)) * (H - top - bottom));
  const first = points[0], last = points[points.length - 1];
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={L(`De ${money(first.price)} el ${dateShort(first.at)} a ${money(last.price)} el ${dateShort(last.at)}`, `From ${money(first.price)} on ${dateShort(first.at)} to ${money(last.price)} on ${dateShort(last.at)}`)}>
        <polyline className="line" points={points.map((p) => `${x(p)},${y(p)}`).join(' ')} />
        {[first, last].map((p, i) => (
          <g key={i}>
            <circle className="dot" cx={x(p)} cy={y(p)} r="4.5" />
            <text className="value" x={i ? W - 2 : 2} y={Math.max(12, y(p) - 9)} textAnchor={i ? 'end' : 'start'}>{money(p.price)}</text>
            <text className="xlabel" x={i ? W - 2 : 2} y={H - 4} textAnchor={i ? 'end' : 'start'}>{dateShort(p.at)}</text>
          </g>
        ))}
      </svg>
    </figure>
  );
}

/** This month's spending climbing day by day over last month's. Drag along it to read any day. */
export function PaceChart({ pace, budget, start }: { pace: Pace; budget: number; start: number }) {
  const L = useL();
  const svg = useRef<SVGSVGElement>(null);
  const today = pace.now.length;
  const [day, setDay] = useState(today);
  const H = 176, top = 14, bottom = 22, right = 4;
  const days = Math.max(pace.daysInMonth, pace.before.length);
  const max = Math.max(1, budget, pace.now[today - 1], pace.before[pace.before.length - 1]) * 1.06;
  const x = (d: number) => ((d - 1) / (days - 1)) * (W - right);
  const y = (v: number) => H - bottom - (v / max) * (H - top - bottom);
  // Spending comes in steps: nothing happens between one trip and the next.
  const steps = (values: number[]) => values.map((v, i) => `${i ? `H${x(i + 1).toFixed(1)}V` : `M${x(1)},`}${y(v).toFixed(1)}`).join('');
  const read = (e: PointerEvent) => {
    const box = svg.current!.getBoundingClientRect();
    setDay(Math.min(today, Math.max(1, Math.round(((e.clientX - box.left) / box.width) * (days - 1)) + 1)));
  };
  const then = pace.before[Math.min(day, pace.before.length) - 1];
  const month = monthLabel(start).toLowerCase();
  const lastMonth = monthLabel(start - 86400000).toLowerCase();
  return (
    <figure className="chart">
      <figcaption className="legend">
        <span><i className="key now" /> {L(`Al ${day} de ${month}`, `By ${month} ${day}`)} <b>{money(pace.now[day - 1], 0)}</b></span>
        <span><i className="key before" /> {L(`Al ${day} de ${lastMonth}`, `By ${lastMonth} ${day}`)} <b>{money(then, 0)}</b></span>
      </figcaption>
      <svg
        ref={svg} viewBox={`0 0 ${W} ${H}`} role="img" className="scrub"
        aria-label={L(`Gasto acumulado: ${money(pace.now[today - 1], 0)} hoy, contra ${money(then, 0)} a esta altura del mes pasado`, `Spending so far: ${money(pace.now[today - 1], 0)} today, against ${money(then, 0)} at this point last month`)}
        onPointerDown={read} onPointerMove={read}
      >
        <line className="axis" x1="0" x2={W} y1={y(0)} y2={y(0)} />
        {budget > 0 && (
          <g>
            <line className="limit-line" x1="0" x2={W} y1={y(budget)} y2={y(budget)} />
            <text className="tick" x="0" y={y(budget) - 5}>{L('Presupuesto', 'Budget')} {moneyShort(budget)}</text>
          </g>
        )}
        <path className="line soft" d={steps(pace.before)} />
        <path className="area" d={`${steps(pace.now)}V${y(0)}H${x(1)}Z`} />
        <path className="line" d={steps(pace.now)} />
        <line className="cross" x1={x(day)} x2={x(day)} y1={top} y2={y(0)} />
        <circle className="dot" cx={x(day)} cy={y(pace.now[day - 1])} r="5" />
        {[1, 10, 20, days].map((d) => <text key={d} className="xlabel" x={x(d)} y={H - 5} textAnchor={d === 1 ? 'start' : d === days ? 'end' : 'middle'}>{d}</text>)}
      </svg>
    </figure>
  );
}
