import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Cloud, CloudOff, Minus, Plus, TrendingDown, TrendingUp, X } from 'lucide-react';
import { STORES, storeDef } from '../lib/catalog';
import { useSyncState } from '../lib/db';
import { money, parseMoney, pct } from '../lib/format';
import { useL } from '../lib/i18n';
import type { Verdict } from '../lib/memory';
import { usePrefs } from '../lib/prefs';
import type { StoreId } from '../lib/types';

// ---------- Android back button: closes the topmost sheet first ----------

const backStack: (() => void)[] = [];

/** Returns true if something was closed. */
export function handleBack(): boolean {
  const top = backStack[backStack.length - 1];
  if (!top) return false;
  top();
  return true;
}

export function useBack(onBack: () => void) {
  const ref = useRef(onBack);
  ref.current = onBack;
  useEffect(() => {
    const fn = () => ref.current();
    backStack.push(fn);
    return () => { backStack.splice(backStack.indexOf(fn), 1); };
  }, []);
}

// ---------- top of the screen ----------

function SyncPill() {
  const L = useL();
  const { household } = usePrefs();
  const { state } = useSyncState();
  if (!household) return null;
  return (
    <span className={'sync ' + state}>
      {state === 'synced' ? <Cloud size={16} /> : <CloudOff size={16} />}
      {state === 'synced' ? L('Compartida', 'Shared') : state === 'connecting' ? L('Conectando', 'Connecting') : L('Sin conexión', 'Offline')}
    </span>
  );
}

/** The top of every screen: a market stall's awning, with the screen's own business above it. */
export function Header({ title, left, children }: { title?: string; left?: ReactNode; children?: ReactNode }) {
  return (
    <header className="top">
      <div className="top-row">
        {title ? <h1>{title}</h1> : left}
        <SyncPill />
      </div>
      {children}
      <div className="awning" aria-hidden="true"><i /></div>
    </header>
  );
}

// ---------- bottom sheet ----------

export function Sheet(props: { title?: ReactNode; onClose: () => void; children: ReactNode; full?: boolean; footer?: ReactNode }) {
  const L = useL();
  const box = useRef<HTMLDivElement>(null);
  // Out of the field first: fields save what's typed in them on the way out.
  const close = () => { (document.activeElement as HTMLElement | null)?.blur?.(); props.onClose(); };
  useBack(close);
  // Whoever moves with a keyboard or a screen reader starts inside the sheet, and goes back to where they were.
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    if (!box.current?.contains(from)) box.current?.focus({ preventScroll: true });
    // Not to a text field, though: that would bring the keyboard back up.
    return () => { if (from && !/^(INPUT|TEXTAREA|SELECT)$/.test(from.tagName)) from.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  return (
    <div className="sheet-backdrop" onClick={close}>
      <div ref={box} tabIndex={-1} className={'sheet' + (props.full ? ' sheet-full' : '')} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div className="sheet-title">{props.title}</div>
          <button className="icon-btn" onClick={close} aria-label={L('Cerrar', 'Close')}><X size={22} /></button>
        </div>
        <div className="sheet-body">{props.children}</div>
        {props.footer && <div className="sheet-foot">{props.footer}</div>}
      </div>
    </div>
  );
}

// ---------- toasts ----------

interface ToastMsg { id: number; text: string; tone?: 'ok' | 'warn'; action?: { label: string; run: () => void } }
let toasts: ToastMsg[] = [];
const toastListeners = new Set<() => void>();

export function toast(text: string, opts: { tone?: 'ok' | 'warn'; action?: ToastMsg['action']; ms?: number } = {}) {
  const t: ToastMsg = { id: Date.now() + Math.random(), text, tone: opts.tone, action: opts.action };
  toasts = [...toasts.slice(-2), t];
  toastListeners.forEach((l) => l());
  setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== t.id);
    toastListeners.forEach((l) => l());
  }, opts.ms ?? (opts.action ? 5000 : 2600));
}

export function Toasts() {
  const list = useSyncExternalStore((l) => { toastListeners.add(l); return () => toastListeners.delete(l); }, () => toasts);
  return (
    <div className="toasts" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={'toast' + (t.tone ? ' toast-' + t.tone : '')}>
          <span>{t.text}</span>
          {t.action && <button onClick={() => { t.action!.run(); toasts = toasts.filter((x) => x.id !== t.id); toastListeners.forEach((l) => l()); }}>{t.action.label}</button>}
        </div>
      ))}
    </div>
  );
}

// ---------- small controls ----------

export function StoreDot({ store, size = 22 }: { store: StoreId; size?: number }) {
  const s = storeDef(store);
  return (
    <span className="store-dot" style={{ background: s.color, color: s.ink, width: size / 16 + 'rem', height: size / 16 + 'rem', fontSize: (size * 0.42) / 16 + 'rem' }} title={s.name} aria-label={s.name}>
      {s.short}
    </span>
  );
}

export function StoreChips(props: { value: StoreId; onChange: (s: StoreId) => void; only?: StoreId[]; otherLabel?: string; scroll?: boolean }) {
  return (
    <div className={'chips' + (props.scroll ? ' chips-scroll' : '')} role="radiogroup">
      {STORES.filter((s) => !props.only || props.only.includes(s.id)).map((s) => (
        <button key={s.id} role="radio" aria-checked={props.value === s.id} className={'chip' + (props.value === s.id ? ' chip-on' : '')} onClick={() => props.onChange(s.id)}>
          <StoreDot store={s.id} size={20} />
          {s.id === 'other' && props.otherLabel ? props.otherLabel : s.name}
        </button>
      ))}
    </div>
  );
}

/** How many. A quiet one, for lists, is only a plus until there's more than one. */
export function Qty({ value, onChange, quiet = false }: { value: number; onChange: (n: number) => void; quiet?: boolean }) {
  const L = useL();
  const single = quiet && value <= 1;
  return (
    <span className={'qty' + (quiet ? ' qty-quiet' : '')} onClick={(e) => e.stopPropagation()}>
      {!single && <button onClick={() => onChange(Math.max(1, value - 1))} disabled={value <= 1} aria-label={L('Menos', 'Fewer')}><Minus size={16} /></button>}
      {!single && <b>{value}</b>}
      <button onClick={() => onChange(Math.min(99, value + 1))} aria-label={L('Más', 'More')}><Plus size={16} /></button>
    </span>
  );
}

/** What's out of the ordinary about a price, in words. */
export function PriceNote({ verdict }: { verdict: Verdict }) {
  const L = useL();
  const { change, cheaper } = verdict;
  return (
    <>
      {change !== null && change > 0 && <span className="note up"><TrendingUp size={13} /> {L(`${pct(change)} más que siempre`, `${pct(change)} more than usual`)}</span>}
      {change !== null && change < 0 && <span className="note down"><TrendingDown size={13} /> {L(`${pct(-change)} menos que siempre`, `${pct(-change)} less than usual`)}</span>}
      {cheaper && (change === null || change > 0) && <span className="note"><StoreDot store={cheaper.store} size={15} /> {L(`a ${money(cheaper.price)} en ${storeDef(cheaper.store).name}`, `${money(cheaper.price)} at ${storeDef(cheaper.store).name}`)}</span>}
    </>
  );
}

/**
 * A lempira amount field. It commits when you leave it; a live one also does while you type, for
 * amounts a button right below makes use of: on an iPhone, tapping a button doesn't leave the field.
 * `touched` tells a price someone typed, even the same one again, from a field that was only visited.
 */
export function PriceInput(props: { value?: number; onCommit: (v: number | undefined, touched: boolean) => void; placeholder?: string; className?: string; ariaLabel?: string; live?: boolean }) {
  const [text, setText] = useState(props.value != null ? String(props.value) : '');
  const focused = useRef(false);
  const touched = useRef(false);
  const commit = (typed: string) => props.onCommit(typed.trim() ? parseMoney(typed) : undefined, touched.current);
  useEffect(() => {
    if (!focused.current) setText(props.value != null ? String(props.value) : '');
  }, [props.value]);
  return (
    <span className={'price-input ' + (props.className ?? '')} onClick={(e) => e.stopPropagation()}>
      <i>L</i>
      <input
        inputMode="decimal"
        value={text}
        placeholder={props.placeholder ?? '0.00'}
        aria-label={props.ariaLabel ?? 'Precio'}
        onFocus={(e) => { focused.current = true; touched.current = false; e.target.select(); }}
        onChange={(e) => { touched.current = true; setText(e.target.value); if (props.live) commit(e.target.value); }}
        onBlur={() => { focused.current = false; commit(text); }}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
      />
    </span>
  );
}

export function Empty({ art, title, children }: { art: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-art">{art}</div>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  );
}

export function Avatar({ name }: { name: string }) {
  if (!name || name === '—') return null;
  // A stable soft colour per person, from their name.
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return <span className="avatar" style={{ background: `hsl(${h} 55% 42%)` }} title={name}>{name.charAt(0).toUpperCase()}</span>;
}
