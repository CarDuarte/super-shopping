import { foodOf, foodsIn } from './foods';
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
  /** Roughly how long it takes in the kitchen. Only what can be tonight's dinner has it: a birthday party doesn't. */
  minutes?: number;
  /** An everyday dinner. There are too many to flick through when adding, so they're found by what's at home. */
  quick?: boolean;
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
  { id: 'baleadas', emoji: '🫓', es: 'Baleadas', en: 'Baleadas', minutes: 40,
    items: need('Harina de trigo, Frijoles rojos, Queso duro, Mantequilla crema, 6 Huevos, 2 Aguacates, Manteca?, Sal?') },
  { id: 'tipico', emoji: '🍛', es: 'Plato típico', en: 'Plato típico', minutes: 45,
    items: need('2 Carne para asar, Chorizo, Frijoles rojos, Arroz, 3 Plátanos maduros, Queso para freír, Mantequilla crema, Tortillas de maíz, Repollo, Aceite?') },
  { id: 'desayuno', emoji: '🍳', es: 'Desayuno catracho', en: 'Honduran breakfast',
    items: need('8 Huevos, Frijoles rojos, Queso semiseco, Mantequilla crema, 2 Plátanos maduros, Aguacate, Tortillas de maíz, Café?') },
  { id: 'chuco', emoji: '🍗', es: 'Pollo chuco', en: 'Pollo chuco', minutes: 45,
    items: need('8 Piezas de pollo, 4 Plátanos verdes, Repollo, 2 Tomates, Cebolla morada, Mayonesa, Ketchup, Harina de trigo?, Consomé de pollo?, Aceite?') },
  { id: 'carneada', emoji: '🔥', es: 'Carneada', en: 'Cookout', minutes: 90,
    items: need('3 Carne para asar, 2 Chorizo, Carbón, 2 Tortillas de maíz, 4 Tomates, 2 Cebolla, Chile dulce, Cilantro, 4 Limones, 2 Aguacates, 2 Refresco 3 L') },
  { id: 'sopafrijoles', emoji: '🥣', es: 'Sopa de frijoles', en: 'Bean soup', minutes: 90,
    items: need('Frijoles rojos, 2 Costilla de cerdo, Yuca, 2 Plátanos verdes, 4 Huevos, Cebolla, Cilantro, Ajo?, Sal?') },
  { id: 'caracol', emoji: '🥥', es: 'Sopa de caracol', en: 'Conch soup', minutes: 60,
    items: need('2 Caracol, 2 Leche de coco, Yuca, 3 Guineos verdes, 2 Zanahorias, Cebolla, Chile dulce, Cilantro, Ajo?, Consomé de camarón?') },
  { id: 'arrozpollo', emoji: '🥘', es: 'Arroz con pollo', en: 'Rice with chicken', minutes: 50,
    items: need('Arroz, 2 Pechuga de pollo, 2 Zanahorias, Chile dulce, Cebolla, Petit pois, Achiote, Ajo?, Aceite?') },
  { id: 'enchiladas', emoji: '🌮', es: 'Enchiladas', en: 'Honduran enchiladas', minutes: 40,
    items: need('Tortillas de maíz, Carne molida, Repollo, 3 Tomates, 4 Huevos, Queso duro, Salsa de tomate, Papas, Aceite?') },
  { id: 'espagueti', emoji: '🍝', es: 'Espagueti con carne', en: 'Spaghetti with meat', minutes: 30,
    items: need('Espagueti, Carne molida, Salsa de tomate, Cebolla, Chile dulce, Queso parmesano, Pan baguette, Ajo?') },
  { id: 'lonchera', emoji: '🎒', es: 'Loncheras de la semana', en: "The week's lunch boxes", months: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    items: need('Pan molde, Jamón, Queso amarillo, 5 Jugo de cajita, Galletas, 5 Manzanas, 5 Yogur, Servilletas?') },
  { id: 'cumple', emoji: '🎂', es: 'Cumpleaños', en: 'Birthday party',
    items: need('Queque, 3 Refresco 3 L, Helado, 3 Churros, Velas de cumpleaños, Vasos desechables, Platos desechables, Servilletas, Hielo') },
  { id: 'nacatamales', emoji: '🫔', es: 'Nacatamales', en: 'Nacatamales', months: [12], minutes: 240,
    items: need('2 Maseca, 3 Carne de cerdo, Arroz, 4 Papas, Petit pois, Aceitunas, Pasas, Hojas de plátano, 2 Chile dulce, 2 Cebolla, Cilantro, Achiote, Manteca?, Ajo?') },
  { id: 'torrejas', emoji: '🍯', es: 'Torrejas', en: 'Torrejas', months: [3, 4, 12],
    items: need('Pan de yema, 2 Rapadura de dulce, 6 Huevos, Canela en raja, Clavos de olor, Aceite?') },
  { id: 'navidad', emoji: '🎄', es: 'Cena de Navidad', en: 'Christmas dinner', months: [12], minutes: 240,
    items: need('Pierna de cerdo, 6 Papas, 3 Zanahorias, Mayonesa, 5 Manzanas, Crema dulce, Uvas, Pan para cena, Jugo de naranja, Mostaza?, 2 Refresco 3 L') },
  { id: 'pescado', emoji: '🐟', es: 'Pescado frito con tajadas', en: 'Fried fish with plantain chips', months: [3, 4], minutes: 40,
    items: need('4 Pescado entero, 4 Plátanos verdes, Repollo, 2 Tomates, Cebolla, 4 Limones, Harina de trigo?, Aceite?') },

  // What gets made on a Tuesday.
  { id: 'huevos', emoji: '🍳', es: 'Huevos con frijoles y maduro', en: 'Eggs, beans and plantain', minutes: 20, quick: true,
    items: need('8 Huevos, Frijoles rojos, 2 Plátanos maduros, Queso semiseco, Mantequilla crema, Tortillas de maíz, Aceite?') },
  { id: 'catrachas', emoji: '🫘', es: 'Catrachitas', en: 'Catrachitas (bean tostadas)', minutes: 15, quick: true,
    items: need('Tortillas de maíz, Frijoles rojos, Queso duro, Salsa de tomate?, Aceite?') },
  { id: 'quesillo', emoji: '🧀', es: 'Tortillas con quesillo', en: 'Tortillas with quesillo', minutes: 15, quick: true,
    items: need('Tortillas de maíz, Quesillo, 3 Tomates, Cebolla, Aceite?') },
  { id: 'molida', emoji: '🥔', es: 'Carne molida con papas', en: 'Ground beef with potatoes', minutes: 30, quick: true,
    items: need('Carne molida, 4 Papas, 2 Tomates, Cebolla, Chile dulce, Arroz, Consomé de pollo?, Aceite?') },
  { id: 'bistec', emoji: '🥩', es: 'Bistec encebollado', en: 'Steak and onions', minutes: 25, quick: true,
    items: need('2 Bistec de res, 2 Cebolla, 2 Tomates, Arroz, Tortillas de maíz, Salsa inglesa?, Ajo?, Aceite?') },
  { id: 'guisado', emoji: '🍲', es: 'Pollo guisado', en: 'Stewed chicken', minutes: 40, quick: true,
    items: need('6 Piezas de pollo, 3 Papas, 2 Zanahorias, 2 Tomates, Cebolla, Chile dulce, Arroz, Consomé de pollo?, Ajo?, Aceite?') },
  { id: 'plancha', emoji: '🥗', es: 'Pollo a la plancha con ensalada', en: 'Grilled chicken with salad', minutes: 25, quick: true,
    items: need('2 Pechuga de pollo, Lechuga, 2 Tomates, Pepino, 2 Limones, Ajo?, Aceite?') },
  { id: 'chuletas', emoji: '🍖', es: 'Chuletas con tajadas', en: 'Pork chops with plantain chips', minutes: 30, quick: true,
    items: need('4 Chuleta de cerdo, 3 Plátanos verdes, Repollo, 2 Tomates, 2 Limones, Aceite?') },
  { id: 'tacos', emoji: '🌯', es: 'Tacos catrachos', en: 'Honduran rolled tacos', minutes: 35, quick: true,
    items: need('2 Tortillas de maíz, 2 Pechuga de pollo, Repollo, Salsa de tomate, Queso duro, Mayonesa?, Aceite?') },
  { id: 'arrozfrito', emoji: '🥡', es: 'Arroz frito con huevo', en: 'Egg fried rice', minutes: 20, quick: true,
    items: need('Arroz, 3 Huevos, Jamón, 2 Zanahorias, Cebolla, Salsa china?, Aceite?') },
  { id: 'atun', emoji: '🥫', es: 'Espagueti con atún', en: 'Spaghetti with tuna', minutes: 20, quick: true,
    items: need('Espagueti, 2 Atún, Salsa de tomate, Cebolla, Chile dulce, Ajo?, Aceite?') },
  { id: 'casamiento', emoji: '🍚', es: 'Casamiento con huevo', en: 'Rice and beans with egg', minutes: 20, quick: true,
    items: need('Arroz, Frijoles rojos, 4 Huevos, Mantequilla crema, Cebolla, Aceite?') },
  { id: 'chorizo', emoji: '🥚', es: 'Huevos con chorizo', en: 'Eggs with chorizo', minutes: 15, quick: true,
    items: need('Chorizo, 6 Huevos, Frijoles rojos, Tortillas de maíz, Aceite?') },
  { id: 'tilapia', emoji: '🐠', es: 'Tilapia con arroz y ensalada', en: 'Tilapia with rice and salad', minutes: 25, quick: true,
    items: need('4 Filete de tilapia, Arroz, Repollo, 2 Tomates, 3 Limones, Ajo?, Aceite?') },
  { id: 'sandwich', emoji: '🥪', es: 'Sándwiches calientes', en: 'Toasted sandwiches', minutes: 10, quick: true,
    items: need('Pan molde, Jamón, Queso amarillo, 2 Tomates, Mayonesa?') },
  { id: 'hotdogs', emoji: '🌭', es: 'Hot dogs', en: 'Hot dogs', minutes: 15, quick: true,
    items: need('Salchichas, Pan para hot dog, Repollo, Ketchup?, Mayonesa?, Mostaza?') },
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

/**
 * Whether something is already on the list, whichever way it was worded: "Tomates lb" covers
 * "Tomates", and any onion covers "Cebolla morada". "Leche" doesn't cover "Leche de coco".
 */
export function isListed(ingredient: string, listed: string[]): boolean {
  const food = foodOf(ingredient);
  if (food) return listed.some((name) => foodsIn(name).some((f) => f.id === food.id || food.like?.includes(f.id)));
  const want = normalize(ingredient);
  return listed.some((name) => {
    const have = normalize(name);
    return have === want || have.startsWith(want + ' ') || want.startsWith(have + ' ');
  });
}
