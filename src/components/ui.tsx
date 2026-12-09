import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { STORES, storeDef } from '../lib/catalog';
import { parseMoney } from '../lib/format';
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

function useBack(onBack: () => void) {
  const ref = useRef(onBack);
  ref.current = onBack;
  useEffect(() => {
    const fn = () => ref.current();
    backStack.push(fn);
    return () => { backStack.splice(backStack.indexOf(fn), 1); };
  }, []);
}

// ---------- bottom sheet ----------

export function Sheet(props: { title?: ReactNode; onClose: () => void; children: ReactNode; full?: boolean; footer?: ReactNode }) {
  useBack(props.onClose);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') props.onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  return (
    <div className="sheet-backdrop" onClick={props.onClose}>
      <div className={'sheet' + (props.full ? ' sheet-full' : '')} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div className="sheet-title">{props.title}</div>
          <button className="icon-btn" onClick={props.onClose} aria-label="Cerrar"><X size={22} /></button>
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
    <span className="store-dot" style={{ background: s.color, width: size / 16 + 'rem', height: size / 16 + 'rem', fontSize: (size * 0.42) / 16 + 'rem' }} title={s.name} aria-label={s.name}>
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

export function Qty({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <span className="qty" onClick={(e) => e.stopPropagation()}>
      <button onClick={() => onChange(Math.max(1, value - 1))} disabled={value <= 1} aria-label="Menos"><Minus size={16} /></button>
      <b>{value}</b>
      <button onClick={() => onChange(Math.min(99, value + 1))} aria-label="Más"><Plus size={16} /></button>
    </span>
  );
}

/** A lempira amount field that only commits when you leave it, so typing "42." isn't fought. */
export function PriceInput(props: { value?: number; onCommit: (v: number | undefined) => void; placeholder?: string; className?: string; ariaLabel?: string }) {
  const [text, setText] = useState(props.value != null ? String(props.value) : '');
  const focused = useRef(false);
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
        onFocus={(e) => { focused.current = true; e.target.select(); }}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => { focused.current = false; props.onCommit(text.trim() ? parseMoney(text) : undefined); }}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
      />
    </span>
  );
}

export function Empty({ emoji, title, children }: { emoji: string; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-emoji">{emoji}</div>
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
