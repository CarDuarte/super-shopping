import type { CategoryId, StoreId } from './types';
import { normalize } from './match';

export interface StoreDef {
  id: StoreId;
  name: string;
  short: string;
  color: string;
  /** Letters on that colour, when white can't be read on it. */
  ink?: string;
  /** Online catalog host. Stores without one get their prices from your own purchases. */
  host?: string;
  /** The catalog can be searched by name but doesn't publish barcodes, so it can't match exact products. */
  searchOnly?: boolean;
}

export const STORES: StoreDef[] = [
  { id: 'colonia', name: 'La Colonia', short: 'LC', color: '#d6211e', host: 'https://www.lacolonia.com' },
  { id: 'walmart', name: 'Walmart', short: 'W', color: '#0071dc', host: 'https://www.walmart.com.hn' },
  { id: 'paiz', name: 'Paiz', short: 'P', color: '#6aa329', host: 'https://www.paiz.com.hn' },
  { id: 'pricesmart', name: 'PriceSmart', short: 'PS', color: '#1b3f94', host: 'https://www.pricesmart.com', searchOnly: true },
  // Publishes no prices anywhere (checked December 2026), so all of them come from trips and scans.
  { id: 'supercoop', name: 'SuperCoop', short: 'SC', color: '#e6c33c', ink: '#7a1616' },
  { id: 'other', name: 'Otro', short: '?', color: '#7a7a7a' },
];

/** Stores whose catalog can be searched by name. */
export const SEARCH_STORES = STORES.filter((s) => s.host);
/** Stores that also publish barcodes, so the very same product can be compared between them. */
export const LIVE_STORES = SEARCH_STORES.filter((s) => !s.searchOnly);

export function storeDef(id: StoreId): StoreDef {
  return STORES.find((s) => s.id === id) ?? STORES[STORES.length - 1];
}

export interface CategoryDef {
  id: CategoryId;
  emoji: string;
  es: string;
  en: string;
  /** Normalized word stems; a name containing a word that starts with one lands in this category. */
  keys: string[];
}

export const CATEGORIES: CategoryDef[] = [
  { id: 'produce', emoji: '🥬', es: 'Frutas y verduras', en: 'Produce',
    keys: ['fruta', 'verdura', 'vegetal', 'tomate', 'cebolla', 'papa', 'platano', 'banano', 'guineo', 'manzana', 'naranja', 'limon', 'aguacate', 'lechuga', 'zanahoria', 'chile', 'ajo', 'cilantro', 'culantro', 'pepino', 'repollo', 'yuca', 'pataste', 'ayote', 'elote', 'mango', 'pina', 'sandia', 'melon', 'uva', 'fresa', 'papaya', 'brocoli', 'apio', 'espinaca', 'jengibre', 'pera', 'kiwi', 'mora', 'camote', 'remolacha', 'champinon', 'hongo', 'apple', 'banana', 'onion', 'potato', 'lettuce', 'carrot', 'garlic', 'avocado', 'lemon', 'orange', 'grape', 'vegetable'] },
  { id: 'meat', emoji: '🥩', es: 'Carnes y mariscos', en: 'Meat & seafood',
    keys: ['carne', 'pollo', 'res', 'cerdo', 'chuleta', 'costilla', 'pechuga', 'muslo', 'molida', 'bistec', 'tajo', 'pescado', 'tilapia', 'camaron', 'marisco', 'chorizo', 'salchicha', 'jamon', 'tocino', 'mortadela', 'embutido', 'atun', 'sardina', 'salmon', 'filete', 'lomo', 'alitas', 'hamburguesa', 'caracol', 'chicharron', 'chicken', 'beef', 'pork', 'fish', 'shrimp', 'bacon', 'ham', 'sausage', 'meat'] },
  { id: 'dairy', emoji: '🥛', es: 'Lácteos y huevos', en: 'Dairy & eggs',
    keys: ['leche', 'queso', 'quesillo', 'mantequilla', 'crema', 'yogur', 'yogurt', 'huevo', 'cuajada', 'requeson', 'margarina', 'lacteo', 'milk', 'cheese', 'butter', 'egg', 'cream'] },
  { id: 'bakery', emoji: '🍞', es: 'Panadería y tortillas', en: 'Bakery & tortillas',
    keys: ['pan', 'tortilla', 'baleada', 'semita', 'rosquilla', 'pastel', 'queque', 'dona', 'croissant', 'baguette', 'panaderia', 'bread', 'cake', 'bagel'] },
  { id: 'pantry', emoji: '🥫', es: 'Abarrotes', en: 'Pantry',
    keys: ['arroz', 'frijol', 'azucar', 'sal', 'aceite', 'harina', 'maseca', 'pasta', 'espagueti', 'fideo', 'salsa', 'ketchup', 'mayonesa', 'mostaza', 'cafe', 'avena', 'cereal', 'cornflakes', 'manteca', 'vinagre', 'consome', 'cubito', 'sopa', 'lenteja', 'garbanzo', 'maiz', 'miel', 'jalea', 'mermelada', 'enlatado', 'especia', 'pimienta', 'comino', 'canela', 'oregano', 'te', 'granola', 'leche de coco', 'rapadura', 'achiote', 'aceituna', 'alcaparra', 'pasa', 'petit pois', 'clavo de olor', 'clavos de olor', 'abarrote', 'rice', 'beans', 'sugar', 'salt', 'oil', 'flour', 'coffee', 'sauce', 'honey', 'oats', 'tea'] },
  { id: 'drinks', emoji: '🥤', es: 'Bebidas', en: 'Drinks',
    keys: ['agua', 'jugo', 'refresco', 'gaseosa', 'coca', 'pepsi', 'cerveza', 'vino', 'ron', 'whisky', 'vodka', 'bebida', 'energizante', 'gatorade', 'soda', 'nectar', 'tampico', 'water', 'juice', 'beer', 'wine', 'drink'] },
  { id: 'snacks', emoji: '🍪', es: 'Snacks y dulces', en: 'Snacks & sweets',
    keys: ['galleta', 'chocolate', 'dulce', 'churro', 'snack', 'boquita', 'confite', 'chicle', 'paleta', 'mani', 'semilla', 'gomita', 'tajadita', 'palomita', 'nacho', 'dorito', 'cookie', 'candy', 'chips', 'popcorn', 'nuts'] },
  { id: 'frozen', emoji: '🧊', es: 'Congelados', en: 'Frozen',
    keys: ['congelad', 'helado', 'hielo', 'pizza', 'nugget', 'frozen', 'ice'] },
  { id: 'cleaning', emoji: '🧽', es: 'Limpieza', en: 'Cleaning',
    keys: ['detergente', 'jabon de platos', 'jabon de trastos', 'jabon en polvo', 'jabon de lavar', 'cloro', 'desinfectante', 'suavizante', 'lavaplatos', 'lavatrastos', 'esponja', 'escoba', 'trapeador', 'bolsa de basura', 'bolsas', 'limpiador', 'limpia', 'insecticida', 'aromatizante', 'pastilla de bano', 'mascon', 'xedex', 'ariel', 'fabuloso', 'bleach', 'detergent', 'sponge', 'cleaner'] },
  { id: 'personal', emoji: '🧴', es: 'Cuidado personal', en: 'Personal care',
    keys: ['shampoo', 'champu', 'acondicionador', 'jabon', 'pasta dental', 'crema dental', 'cepillo', 'desodorante', 'papel higienico', 'papel', 'toalla sanitaria', 'toallas femeninas', 'rasuradora', 'afeitar', 'locion', 'enjuague', 'hilo dental', 'algodon', 'protector solar', 'bloqueador', 'medicina', 'vitamina', 'acetaminofen', 'curita', 'soap', 'toothpaste', 'deodorant', 'toilet', 'razor', 'lotion'] },
  { id: 'baby', emoji: '🍼', es: 'Bebé', en: 'Baby',
    keys: ['panal', 'toallitas', 'bebe', 'formula', 'compota', 'biberon', 'pepe', 'diaper', 'wipes', 'baby'] },
  { id: 'pets', emoji: '🐾', es: 'Mascotas', en: 'Pets',
    keys: ['perro', 'gato', 'mascota', 'croqueta', 'concentrado', 'arena para gato', 'dog', 'cat', 'pet'] },
  { id: 'home', emoji: '🏠', es: 'Hogar', en: 'Household',
    keys: ['foco', 'bombillo', 'bateria', 'pila', 'servilleta', 'aluminio', 'papel aluminio', 'papel toalla', 'papel encerado', 'vaso', 'plato desechable', 'desechable', 'vela', 'fosforo', 'encendedor', 'carbon', 'gas', 'cinta', 'bulb', 'battery', 'napkin', 'foil', 'candle'] },
  { id: 'other', emoji: '🛒', es: 'Otros', en: 'Other', keys: [] },
];

export function categoryDef(id: CategoryId): CategoryDef {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1];
}

/**
 * Guess the aisle for a product name. The word that comes first decides, because in Spanish the
 * thing itself leads ("salsa de tomate" is a sauce, "jugo de naranja" a drink). When two keys
 * start at the same place the longer, more specific one wins ("papel higienico" over "papel").
 */
export function categorize(name: string): CategoryId {
  const text = ` ${normalize(name)} `;
  let best: { id: CategoryId; len: number; pos: number } | null = null;
  for (const cat of CATEGORIES) {
    for (const key of cat.keys) {
      // Short keys ("pan", "sal", "te") must be the whole word, give or take a plural.
      const pos = key.length > 3
        ? text.indexOf(` ${key}`)
        : Math.max(text.indexOf(` ${key} `), text.indexOf(` ${key}s `), text.indexOf(` ${key}es `));
      if (pos < 0) continue;
      if (!best || pos < best.pos || (pos === best.pos && key.length > best.len)) {
        best = { id: cat.id, len: key.length, pos };
      }
    }
  }
  return best?.id ?? 'other';
}

/** Map a store's own category path ("/Lácteos/Leches/") to one of ours. */
export function categorizePath(path: string | undefined, fallbackName: string): CategoryId {
  if (path) {
    const p = normalize(path);
    const table: [string, CategoryId][] = [
      ['fruta', 'produce'], ['verdura', 'produce'], ['carne', 'meat'], ['pollo', 'meat'], ['marisco', 'meat'],
      ['pescad', 'meat'], ['embutido', 'meat'], ['lacteo', 'dairy'], ['huevo', 'dairy'], ['panaderia', 'bakery'],
      ['tortill', 'bakery'], ['bebida', 'drinks'], ['licor', 'drinks'], ['cerveza', 'drinks'], ['snack', 'snacks'],
      ['dulce', 'snacks'], ['galleta', 'snacks'], ['congelad', 'frozen'], ['limpieza', 'cleaning'],
      ['lavanderia', 'cleaning'], ['cuidado personal', 'personal'], ['higiene', 'personal'], ['belleza', 'personal'],
      ['farmacia', 'personal'], ['salud', 'personal'], ['bebe', 'baby'], ['mascota', 'pets'], ['hogar', 'home'],
      ['abarrote', 'pantry'], ['despensa', 'pantry'],
    ];
    for (const [key, cat] of table) if (p.includes(key)) return cat;
  }
  return categorize(fallbackName);
}
