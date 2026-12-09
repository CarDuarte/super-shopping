import { getPrefs } from './prefs';

const locale = () => (getPrefs().lang === 'en' ? 'en-US' : 'es-HN');

/** Lempiras: "L 1,234.50". */
export function money(n: number, decimals = 2): string {
  return 'L ' + n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** Compact for chart labels: "L 12.4k". */
export function moneyShort(n: number): string {
  if (n >= 10000) return 'L ' + (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return 'L ' + Math.round(n).toLocaleString('en-US');
}

export function pct(n: number, signed = false): string {
  const v = Math.round(n * 100);
  return (signed && v > 0 ? '+' : '') + v + '%';
}

export function dateShort(t: number): string {
  return new Date(t).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
}

export function dateLong(t: number): string {
  return new Date(t).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export function monthLabel(t: number, long = false): string {
  return new Date(t).toLocaleDateString(locale(), long ? { month: 'long', year: 'numeric' } : { month: 'short' }).replace('.', '');
}

export function weekdayName(day: number): string {
  // 2023-01-01 was a Sunday.
  return new Date(2023, 0, 1 + day).toLocaleDateString(locale(), { weekday: 'long' });
}

export function toDateInput(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function fromDateInput(s: string, keepTimeOf: number): number {
  const [y, m, d] = s.split('-').map(Number);
  const base = new Date(keepTimeOf);
  return new Date(y, m - 1, d, base.getHours(), base.getMinutes()).getTime();
}

export function parseMoney(s: string): number | undefined {
  const v = parseFloat(s.replace(',', '.').replace(/[^0-9.]/g, ''));
  return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : undefined;
}
