import { useSyncExternalStore } from 'react';
import { firebaseConfig, isFirebaseConfigured } from './firebase-config';
import type { Item, Kitchen, Product, SharedSettings, Trip } from './types';

/**
 * One small data layer with two homes for the data:
 *  - this device (localStorage), used until a shared list is set up
 *  - Firestore, under households/{code}/..., once the household is shared
 * Screens read through useCollection() and never care which one is active.
 */

export type Col = 'items' | 'trips' | 'products' | 'meta';
type DocOf<C extends Col> = C extends 'items' ? Item : C extends 'trips' ? Trip : C extends 'products' ? Product : SharedSettings | Kitchen;

const COLS: Col[] = ['items', 'trips', 'products', 'meta'];
const LS_PREFIX = 'ss:data:';

interface Backend {
  set(col: Col, id: string, data: object): Promise<void>;
  patch(col: Col, id: string, data: object): Promise<void>;
  remove(col: Col, id: string): Promise<void>;
  stop(): void;
}

export type SyncState = 'local' | 'connecting' | 'synced' | 'offline' | 'error';

const cache: Record<Col, Map<string, any>> = { items: new Map(), trips: new Map(), products: new Map(), meta: new Map() };
const snapshots: Record<Col, any[]> = { items: [], trips: [], products: [], meta: [] };
const listeners = new Set<() => void>();
let syncState: SyncState = 'local';
let syncError = '';
let backend: Backend;

function publish(col: Col) {
  snapshots[col] = [...cache[col].values()];
  listeners.forEach((l) => l());
}

function setSyncState(s: SyncState, err = '') {
  syncState = s;
  syncError = err;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/**
 * Changes some fields of a record the way Firestore does it: inside a map, the fields that aren't
 * mentioned stay as they are. Both homes have to agree on this, or saying something about the rice
 * would forget what was said about the beans on one of them.
 */
export function mergeFields(old: any, data: object): any {
  const isMap = (v: unknown): v is object => typeof v === 'object' && v !== null && !Array.isArray(v);
  const out = { ...old };
  for (const [key, value] of Object.entries(data)) out[key] = isMap(value) && isMap(out[key]) ? mergeFields(out[key], value) : value;
  return out;
}

// ---------- this device ----------

function readLocal(col: Col): Map<string, any> {
  try {
    const raw = localStorage.getItem(LS_PREFIX + col);
    const arr: any[] = raw ? JSON.parse(raw) : [];
    return new Map(arr.map((d) => [d.id, d]));
  } catch {
    return new Map();
  }
}

function localBackend(): Backend {
  for (const col of COLS) {
    cache[col] = readLocal(col);
    publish(col);
  }
  const save = (col: Col) => {
    localStorage.setItem(LS_PREFIX + col, JSON.stringify([...cache[col].values()]));
    publish(col);
  };
  return {
    async set(col, id, data) { cache[col].set(id, { ...data, id }); save(col); },
    async patch(col, id, data) { cache[col].set(id, { ...mergeFields(cache[col].get(id), data), id }); save(col); },
    async remove(col, id) { cache[col].delete(id); save(col); },
    stop() {},
  };
}

// ---------- shared (Firestore) ----------

let fsModule: typeof import('firebase/firestore') | null = null;
let fsDb: import('firebase/firestore').Firestore | null = null;

async function firestore() {
  if (!fsModule || !fsDb) {
    const [{ initializeApp }, fs] = await Promise.all([import('firebase/app'), import('firebase/firestore')]);
    const app = initializeApp(firebaseConfig);
    fsModule = fs;
    // Keeps a copy on the phone so the list still works with no signal inside the store.
    fsDb = fs.initializeFirestore(app, {
      localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }),
      ignoreUndefinedProperties: true,
    });
  }
  return { fs: fsModule, db: fsDb };
}

async function cloudBackend(household: string): Promise<Backend> {
  const { fs, db } = await firestore();
  const ref = (col: Col, id?: string) =>
    id ? fs.doc(db, 'households', household, col, id) : fs.collection(db, 'households', household, col);
  for (const col of COLS) { cache[col] = new Map(); publish(col); }
  const stops = COLS.map((col) =>
    fs.onSnapshot(
      ref(col) as import('firebase/firestore').CollectionReference,
      { includeMetadataChanges: true },
      (snap) => {
        cache[col] = new Map(snap.docs.map((d) => [d.id, { ...d.data(), id: d.id }]));
        publish(col);
        if (col === 'items') setSyncState(snap.metadata.fromCache ? 'offline' : 'synced');
      },
      (err) => setSyncState('error', err.message),
    ),
  );
  // Writes resolve only once the server confirms; the local copy updates at once, so don't wait on them.
  const fire = (p: Promise<unknown>) => { p.catch((err) => setSyncState('error', err.message)); return Promise.resolve(); };
  return {
    set: (col, id, data) => fire(fs.setDoc(ref(col, id) as any, strip(data))),
    patch: (col, id, data) => fire(fs.setDoc(ref(col, id) as any, strip(data), { merge: true })),
    remove: (col, id) => fire(fs.deleteDoc(ref(col, id) as any)),
    stop: () => stops.forEach((s) => s()),
  };
}

function strip(data: object) {
  const { id: _id, ...rest } = data as any;
  return rest;
}

// ---------- public API ----------

backend = localBackend();

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** A long random code. Knowing it is what grants access to a household, so it must not be guessable. */
export function newHouseholdCode(): string {
  // 24 characters from a 32-letter alphabet: 120 bits. The database rules require at least 20.
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
}

export function isValidHouseholdCode(code: string): boolean {
  return /^[a-z0-9]{20,40}$/.test(code);
}

/** Switch to a shared household. With upload=true the data already on this device is copied up first. */
export async function connectHousehold(code: string, upload: boolean): Promise<void> {
  if (!isFirebaseConfigured) throw new Error('Firebase is not configured');
  const carry = upload ? COLS.map((col) => [col, [...readLocal(col).values()]] as const) : [];
  setSyncState('connecting');
  backend.stop();
  try {
    backend = await cloudBackend(code);
    for (const [col, docs] of carry) for (const d of docs) await backend.set(col, d.id, d);
  } catch (err) {
    backend = localBackend();
    setSyncState('error', err instanceof Error ? err.message : String(err));
    throw err;
  }
}

/** Go back to keeping data on this device only. The shared household itself is left untouched. */
export function disconnectHousehold(keepCopy: boolean) {
  if (keepCopy) {
    for (const col of COLS) localStorage.setItem(LS_PREFIX + col, JSON.stringify([...cache[col].values()]));
  }
  backend.stop();
  backend = localBackend();
  setSyncState('local');
}

export function useCollection<C extends Col>(col: C): DocOf<C>[] {
  return useSyncExternalStore(subscribe, () => snapshots[col] as DocOf<C>[]);
}

export function useSyncState(): { state: SyncState; error: string } {
  const state = useSyncExternalStore(subscribe, () => syncState);
  return { state, error: syncError };
}

export function getAll<C extends Col>(col: C): DocOf<C>[] {
  return snapshots[col] as DocOf<C>[];
}

export const db = {
  set: <C extends Col>(col: C, doc: DocOf<C>) => backend.set(col, doc.id, doc),
  patch: <C extends Col>(col: C, id: string, data: Partial<DocOf<C>>) => backend.patch(col, id, data),
  remove: (col: Col, id: string) => backend.remove(col, id),
};
