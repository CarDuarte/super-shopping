import { normalize } from './match';

/**
 * Meals that go on the list in one tap. The ingredients are in Spanish in both languages because
 * that's how the stores' catalogs know them, which is what finds their prices.
 */

export interface Ingredient {
  name: string;
  /** For four people. */
  qty: number;
  /** Usually already in the kitchen: offered, but not added unless asked for. */
  staple?: boolean;
}

export interface Meal {
  id: string;
  emoji: string;
  es: string;
  en: string;
  /** Months it belongs to, 1 to 12. In season it comes first. */
  months?: number[];
  items: Ingredient[];
}

/** "2 tomates, aceite?" -> two tomatoes, and oil if there's none at home. */
function need(text: string): Ingredient[] {
  return text.split(',').map((part) => {
    const m = part.trim().match(/^(\d+)?\s*(.+?)(\?)?$/)!;
    return { name: m[2], qty: m[1] ? Number(m[1]) : 1, ...(m[3] ? { staple: true } : {}) };
  });
}

export const MEALS: Meal[] = [
  { id: 'baleadas', emoji: '🫓', es: 'Baleadas', en: 'Baleadas',
    items: need('Harina de trigo, Frijoles rojos, Queso duro, Mantequilla crema, 6 Huevos, 2 Aguacates, Manteca?, Sal?') },
  { id: 'tipico', emoji: '🍛', es: 'Plato típico', en: 'Plato típico',
    items: need('2 Carne para asar, Chorizo, Frijoles rojos, Arroz, 3 Plátanos maduros, Queso para freír, Mantequilla crema, Tortillas de maíz, Repollo, Aceite?') },
  { id: 'desayuno', emoji: '🍳', es: 'Desayuno catracho', en: 'Honduran breakfast',
    items: need('8 Huevos, Frijoles rojos, Queso semiseco, Mantequilla crema, 2 Plátanos maduros, Aguacate, Tortillas de maíz, Café?') },
  { id: 'chuco', emoji: '🍗', es: 'Pollo chuco', en: 'Pollo chuco',
    items: need('8 Piezas de pollo, 4 Plátanos verdes, Repollo, 2 Tomates, Cebolla morada, Mayonesa, Ketchup, Harina de trigo?, Consomé de pollo?, Aceite?') },
  { id: 'carneada', emoji: '🔥', es: 'Carneada', en: 'Cookout',
    items: need('3 Carne para asar, 2 Chorizo, Carbón, 2 Tortillas de maíz, 4 Tomates, 2 Cebolla, Chile dulce, Cilantro, 4 Limones, 2 Aguacates, 2 Refresco 3 L') },
  { id: 'sopafrijoles', emoji: '🥣', es: 'Sopa de frijoles', en: 'Bean soup',
    items: need('Frijoles rojos, 2 Costilla de cerdo, Yuca, 2 Plátanos verdes, 4 Huevos, Cebolla, Cilantro, Ajo?, Sal?') },
  { id: 'caracol', emoji: '🥥', es: 'Sopa de caracol', en: 'Conch soup',
    items: need('2 Caracol, 2 Leche de coco, Yuca, 3 Guineos verdes, 2 Zanahorias, Cebolla, Chile dulce, Cilantro, Ajo?, Consomé de camarón?') },
  { id: 'arrozpollo', emoji: '🥘', es: 'Arroz con pollo', en: 'Rice with chicken',
    items: need('Arroz, 2 Pechuga de pollo, 2 Zanahorias, Chile dulce, Cebolla, Petit pois, Achiote, Ajo?, Aceite?') },
  { id: 'enchiladas', emoji: '🌮', es: 'Enchiladas', en: 'Honduran enchiladas',
    items: need('Tortillas de maíz, Carne molida, Repollo, 3 Tomates, 4 Huevos, Queso duro, Salsa de tomate, Papas, Aceite?') },
  { id: 'espagueti', emoji: '🍝', es: 'Espagueti con carne', en: 'Spaghetti with meat',
    items: need('Espagueti, Carne molida, Salsa de tomate, Cebolla, Chile dulce, Queso parmesano, Pan baguette, Ajo?') },
  { id: 'lonchera', emoji: '🎒', es: 'Loncheras de la semana', en: "The week's lunch boxes", months: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    items: need('Pan molde, Jamón, Queso amarillo, 5 Jugo de cajita, Galletas, 5 Manzanas, 5 Yogur, Servilletas?') },
  { id: 'cumple', emoji: '🎂', es: 'Cumpleaños', en: 'Birthday party',
    items: need('Queque, 3 Refresco 3 L, Helado, 3 Churros, Velas de cumpleaños, Vasos desechables, Platos desechables, Servilletas, Hielo') },
  { id: 'nacatamales', emoji: '🫔', es: 'Nacatamales', en: 'Nacatamales', months: [12],
    items: need('2 Maseca, 3 Carne de cerdo, Arroz, 4 Papas, Petit pois, Aceitunas, Pasas, Hojas de plátano, 2 Chile dulce, 2 Cebolla, Cilantro, Achiote, Manteca?, Ajo?') },
  { id: 'torrejas', emoji: '🍯', es: 'Torrejas', en: 'Torrejas', months: [3, 4, 12],
    items: need('Pan de yema, 2 Rapadura de dulce, 6 Huevos, Canela en raja, Clavos de olor, Aceite?') },
  { id: 'navidad', emoji: '🎄', es: 'Cena de Navidad', en: 'Christmas dinner', months: [12],
    items: need('Pierna de cerdo, 6 Papas, 3 Zanahorias, Mayonesa, 5 Manzanas, Crema dulce, Uvas, Pan para cena, Jugo de naranja, Mostaza?, 2 Refresco 3 L') },
  { id: 'pescado', emoji: '🐟', es: 'Pescado frito con tajadas', en: 'Fried fish with plantain chips', months: [3, 4],
    items: need('4 Pescado entero, 4 Plátanos verdes, Repollo, 2 Tomates, Cebolla, 4 Limones, Harina de trigo?, Aceite?') },
];

/** What a meal needs for so many people. Halves are rounded up: nobody buys half an onion. */
export function forPeople(meal: Meal, people: number): Ingredient[] {
  return meal.items.map((i) => ({ ...i, qty: Math.max(1, Math.ceil((i.qty * people) / 4 - 0.01)) }));
}

/** In season first. */
export function mealsFor(month: number): Meal[] {
  const inSeason = (m: Meal) => m.months !== undefined && m.months.length < 6 && m.months.includes(month);
  return [...MEALS.filter(inSeason), ...MEALS.filter((m) => !inSeason(m) && (!m.months || m.months.includes(month)))];
}

export function isInSeason(meal: Meal, month: number): boolean {
  return meal.months !== undefined && meal.months.length < 6 && meal.months.includes(month);
}

/** Whether something is already on the list, whichever way it was worded: "Tomates lb" covers "Tomates". */
export function isListed(ingredient: string, listed: string[]): boolean {
  const want = normalize(ingredient);
  return listed.some((name) => {
    const have = normalize(name);
    return have === want || have.startsWith(want + ' ') || want.startsWith(have + ' ');
  });
}
