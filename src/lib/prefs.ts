import { useSyncExternalStore } from 'react';
import type { StoreId } from './types';

/** Settings that belong to this device, not to the shared household. */
export interface Prefs {
  name: string;
  lang: 'es' | 'en';
  theme: 'auto' | 'light' | 'dark';
  household: string;
  store: StoreId;
  tripBudget: number;
  onboarded: boolean;
  /** Keep the screen on while there are things in the cart. */
  awake: boolean;
  /** How many sit down to eat: what a meal's quantities are for. */
  people: number;
}

const KEY = 'ss:prefs';

function load(): Prefs {
  const defaults: Prefs = {
    name: '',
    lang: navigator.language?.toLowerCase().startsWith('en') ? 'en' : 'es',
    theme: 'auto',
    household: '',
    store: 'colonia',
    tripBudget: 0,
    onboarded: false,
    awake: true,
    people: 4,
  };
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return defaults;
  }
}

let prefs = load();
const listeners = new Set<() => void>();

export function getPrefs(): Prefs {
  return prefs;
}

export function setPrefs(patch: Partial<Prefs>) {
  prefs = { ...prefs, ...patch };
  localStorage.setItem(KEY, JSON.stringify(prefs));
  listeners.forEach((l) => l());
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => prefs,
  );
}
