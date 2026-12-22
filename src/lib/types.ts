export type StoreId = 'colonia' | 'walmart' | 'paiz' | 'pricesmart' | 'supercoop' | 'other';

export type CategoryId =
  | 'produce' | 'meat' | 'dairy' | 'bakery' | 'pantry' | 'drinks' | 'snacks'
  | 'frozen' | 'cleaning' | 'personal' | 'baby' | 'pets' | 'home' | 'other';

/** One line on the shared shopping list. */
export interface Item {
  id: string;
  name: string;
  qty: number;
  category: CategoryId;
  note?: string;
  addedBy: string;
  createdAt: number;
  checked: boolean;
  checkedAt?: number;
  /** Price for one unit, in lempiras. */
  price?: number;
  /** Where that price came from. */
  priceStore?: StoreId;
  /** Someone typed the price, off a shelf or a receipt, so it's what it costs wherever the trip is. */
  typed?: boolean;
  ean?: string;
  productName?: string;
  image?: string;
}

export interface TripItem {
  name: string;
  qty: number;
  price: number;
  /** The price is another store's, never corrected: good enough for the total, but not what it costs here. */
  guess?: boolean;
  category: CategoryId;
  ean?: string;
  productName?: string;
  addedBy?: string;
}

/** A finished shopping trip. */
export interface Trip {
  id: string;
  date: number;
  store: StoreId;
  items: TripItem[];
  /** What was actually paid. Equals the item sum unless a receipt total was entered. */
  total: number;
  by: string;
  /** The aisles in the order they were walked, when the checks told. It's how each store's route is learned. */
  route?: CategoryId[];
  demo?: boolean;
}

/** A product the household has seen: scanned, picked from a price search or bought. */
export interface Product {
  /** Barcode, used as the document id. */
  id: string;
  name: string;
  brand?: string;
  image?: string;
  category?: CategoryId;
  /** The list wording this product was matched to, e.g. "leche". */
  alias?: string;
  prices?: Partial<Record<StoreId, { price: number; at: number }>>;
}

export interface SharedSettings {
  id: 'settings';
  monthlyBudget?: number;
}

/**
 * What someone said about the kitchen, for both phones: when, by food or by meal. The latest thing
 * said about a food counts, and a later purchase counts over both. Each is a single number, 0 once
 * it's taken back, so that two phones saying things at the same time don't undo each other.
 */
export interface Kitchen {
  id: 'kitchen';
  /** "We're out of this." */
  out?: Record<string, number>;
  /** "We do have this." */
  has?: Record<string, number>;
  /** "We cooked this", by meal. */
  cooked?: Record<string, number>;
}

/** A live price found in a store's online catalog. */
export interface PriceHit {
  store: StoreId;
  name: string;
  brand?: string;
  ean?: string;
  price: number;
  listPrice?: number;
  image?: string;
  link?: string;
  categoryPath?: string;
}
