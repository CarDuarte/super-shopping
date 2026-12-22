import { normalize } from './match';

/**
 * The foods the meals are made of, and how to tell them apart in what people write. A trip says
 * "Frijoles rojos 4 lb" or "lb de tomate" and a recipe says "Frijoles rojos" and "Tomates": both
 * have to end up at the same food, and "Leche de coco" must not end up at milk.
 */

export interface Food {
  /** Goes into the record both phones share, so it can't change once it's out there. */
  id: string;
  /** What it's called in a sentence. */
  name: string;
  /** How many days it's usually around: until it goes bad or, when it doesn't, until it's used up. */
  days: number;
  /**
   * What cooking with it leaves: nothing of what's fresh, one pack less of what comes in packs, and
   * about as much as before of what's used by the handful.
   */
  kind: 'fresh' | 'pack' | 'bulk';
  /** Other foods that do the job just as well. */
  like?: string[];
  /** How a name starts when it's this, in Spanish, where the thing itself leads: "pechuga de pollo". */
  es: string[][];
  /** How a name ends when it's this, in English, where the thing itself comes last: "chicken breast". */
  en: string[][];
  /** Words that make it something else: "papas fritas", "crema dental". */
  not: string[];
}

const phrases = (text: string) => text.split(',').map((p) => p.trim().split(' ')).filter((p) => p[0]);

function food(id: string, name: string, days: number, kind: Food['kind'], es: string, en = '', not = '', like?: string[]): Food {
  return { id, name, days, kind, es: phrases(es), en: phrases(en), not: not ? not.split(' ') : [], ...(like ? { like } : {}) };
}

export const FOODS: Food[] = [
  // Fruits and vegetables
  food('tomate', 'Tomates', 7, 'fresh', 'tomate, jitomate', 'tomato', 'pasta salsa seco deshidratado enlatado'),
  food('cebolla', 'Cebolla', 18, 'bulk', 'cebolla', 'onion', 'encurtida aro'),
  food('ajo', 'Ajo', 30, 'bulk', 'ajo', 'garlic, garlic clove'),
  food('papa', 'Papas', 16, 'bulk', 'papa, papita', 'potato', 'lay pringle ruffle barbacoa tostada francesa sweet'),
  food('zanahoria', 'Zanahorias', 14, 'bulk', 'zanahoria', 'carrot'),
  food('chile', 'Chile dulce', 8, 'fresh', 'chile, chile dulce, chile morron, pimiento', 'bell pepper, sweet pepper, green pepper, red pepper',
    'jalapeno picante habanero chipotle cobanero cabro seco ancho guajillo serrano tabasco encurtido salsa'),
  food('repollo', 'Repollo', 10, 'bulk', 'repollo', 'cabbage'),
  food('lechuga', 'Lechuga', 5, 'fresh', 'lechuga', 'lettuce', '', ['repollo']),
  food('pepino', 'Pepino', 7, 'fresh', 'pepino', 'cucumber', 'encurtido'),
  food('aguacate', 'Aguacates', 4, 'fresh', 'aguacate', 'avocado'),
  food('limon', 'Limones', 14, 'bulk', 'limon', 'lime, lemon'),
  food('cilantro', 'Cilantro', 5, 'fresh', 'cilantro, culantro', 'cilantro'),
  food('yuca', 'Yuca', 6, 'fresh', 'yuca', 'yuca, cassava', 'almidon'),
  // "Plátanos" on its own could be either, and green ones are ripe within the week.
  food('platano', 'Plátanos', 7, 'fresh', 'platano', 'plantain', 'tostado'),
  food('platanomaduro', 'Plátanos maduros', 6, 'fresh', 'platano maduro, maduro', 'ripe plantain, sweet plantain', '', ['platano']),
  food('platanoverde', 'Plátanos verdes', 8, 'fresh', 'platano verde', 'green plantain', '', ['platano']),
  food('guineo', 'Guineos verdes', 6, 'fresh', 'guineo, banano verde, minimo verde', 'green banana', 'maduro'),
  food('manzana', 'Manzanas', 14, 'fresh', 'manzana', 'apple'),
  food('uva', 'Uvas', 6, 'fresh', 'uva', 'grape', 'pasa'),
  food('hojaplatano', 'Hojas de plátano', 5, 'fresh', 'hoja de platano, hoja para nacatamal, hoja para tamal', 'banana leave'),

  // Meat and fish
  food('pollo', 'Pollo', 4, 'fresh',
    'pollo, carne de pollo, pechuga, pechuga de pollo, muslo, muslo de pollo, pierna de pollo, ala de pollo, alita, alita de pollo, cuadril, cuadril de pollo, filete de pollo, filete de pechuga, fajita de pollo, milanesa de pollo, gallina',
    'chicken, chicken breast, chicken thigh, chicken leg, chicken wing, chicken drumstick, chicken piece', 'asado rostizado ahumado ahumada empanizado empanizada pavo'),
  food('res', 'Carne de res', 4, 'fresh',
    'res, carne, carne de res, carne asada, bistec, bistec de res, bisteck, biftec, tajo, tajo de res, lomo, lomo de res, lomo de aguja, fajita, fajita de res, filete de res, posta de res, puyazo, churrasco, mano de piedra',
    'beef, steak, stew meat', 'molida cerdo pollo pavo soya vegetal hamburguesa enlatada seca fria corned'),
  food('molida', 'Carne molida', 3, 'fresh', 'carne molida, molida, res molida, carne de res molida, carne para hamburguesa, carne de hamburguesa', 'ground beef, ground meat, minced meat', 'soya pavo'),
  food('cerdo', 'Carne de cerdo', 4, 'fresh', 'cerdo, carne de cerdo, lomo de cerdo, posta de cerdo, chancho, carne de chancho', 'pork, pork loin, pork meat, pork shoulder'),
  food('pierna', 'Pierna de cerdo', 5, 'fresh', 'pierna de cerdo, pierna de chancho, pernil, pernil de cerdo', 'pork leg'),
  food('chuleta', 'Chuletas', 4, 'fresh', 'chuleta, chuleta de cerdo', 'pork chop'),
  food('costilla', 'Costilla', 4, 'fresh', 'costilla, costilla de cerdo, costilla de res, costillita', 'rib'),
  food('pescado', 'Pescado', 3, 'fresh', 'pescado, filete de pescado, tilapia, filete de tilapia, corvina, curvina, robalo, pargo, mojarra, salmon', 'fish, fish fillet, tilapia, tilapia fillet, salmon', 'seco salado enlatado'),
  food('caracol', 'Caracol', 3, 'fresh', 'caracol', 'conch', 'pasta'),
  food('chorizo', 'Chorizo', 10, 'fresh', 'chorizo, longaniza', 'chorizo', 'soya'),
  food('salchicha', 'Salchichas', 12, 'fresh', 'salchicha, salchicha de pollo, salchicha de pavo, salchicha de res', 'sausage, hot dog'),
  food('jamon', 'Jamón', 8, 'fresh', 'jamon, jamon de pavo, jamon de pollo, jamon de cerdo', 'ham', 'endiablado'),
  food('atun', 'Atún', 60, 'pack', 'atun', 'tuna', 'fresco'),

  // Dairy and eggs
  food('huevo', 'Huevos', 14, 'bulk', 'huevo', 'egg', 'chocolate kinder pascua sorpresa codorniz easter'),
  food('leche', 'Leche', 7, 'bulk', 'leche', 'milk', 'condensada evaporada coco almendra soya chocolate condensed evaporated coconut almond soy oat'),
  food('queso', 'Queso', 12, 'bulk', 'queso, quesito, queso de freir', 'cheese', 'crema gouda azul cottage suizo philadelphia soya untar nacho cream blue swiss', ['quesillo']),
  food('quesillo', 'Quesillo', 10, 'bulk', 'quesillo, queso mozzarella, queso mozarella, queso mozarela, mozzarella, mozarella', 'mozzarella, mozzarella cheese'),
  food('parmesano', 'Queso parmesano', 45, 'bulk', 'queso parmesano, parmesano', 'parmesan, parmesan cheese'),
  food('quesoamarillo', 'Queso amarillo', 20, 'bulk', 'queso amarillo, queso cheddar, queso americano, queso procesado, queso kraft, queso para sandwich', 'cheddar, cheddar cheese, american cheese, yellow cheese'),
  // In Honduras "mantequilla" is the cream; the kind in bars is another thing.
  food('crema', 'Mantequilla crema', 12, 'bulk', 'mantequilla, mantequilla crema, mantequilla rala, mantequilla de costal, crema, crema acida, crema de leche', 'sour cream',
    'mani barra amarilla sal dulce batir chantilly dental afeitar mano corporal cara facial cuerpo peinar humectante hidratante solar nivea pond'),
  food('cremadulce', 'Crema dulce', 14, 'pack', 'crema dulce, crema para batir, crema de batir, crema chantilly', 'whipping cream, heavy cream'),

  // Bread and tortillas
  food('tortilla', 'Tortillas de maíz', 6, 'fresh', 'tortilla, tortilla de maiz', 'tortilla, corn tortilla', 'harina trigo tostada nacho integral espanola flour', ['maseca']),
  food('tortillaharina', 'Tortillas de harina', 8, 'fresh', 'tortilla de harina, tortilla harina, tortilla de trigo, tortilla integral, tortilla para baleada, tortilla de baleada', 'flour tortilla'),
  food('panmolde', 'Pan molde', 7, 'bulk', 'pan molde, pan de molde, pan blanco, pan integral, pan bimbo, pan sandwich, pan de sandwich, pan para sandwich, pan cuadrado', 'bread', 'banana sweet garlic crumb coconut'),
  food('pan', 'Pan', 4, 'fresh', 'pan, pan baguette, baguette, pan de ajo, pan de agua', 'baguette, french bread, garlic bread', 'dulce coco yema rallado hamburguesa pita perro', ['panmolde']),
  food('panhotdog', 'Pan para hot dog', 7, 'fresh', 'pan para hot dog, pan de hot dog, pan hot dog, pan para perro caliente, pan de perro caliente', 'hot dog bun'),
  food('pancena', 'Pan para cena', 4, 'fresh', 'pan para cena, pan de cena', 'dinner roll'),

  // Pantry
  food('arroz', 'Arroz', 35, 'bulk', 'arroz', 'rice', 'inflado'),
  food('frijol', 'Frijoles', 30, 'bulk', 'frijol, frijol frito, frijolito', 'bean', 'soya green coffee jelly soy string vanilla'),
  // Baleadas come out just as well with tortillas from the store.
  food('harina', 'Harina de trigo', 40, 'bulk', 'harina, harina de trigo', 'flour', 'maiz avena panqueque hotcake corn almond coconut oat rice', ['tortillaharina']),
  food('maseca', 'Maseca', 30, 'bulk', 'maseca, harina maseca, harina de maiz, masa, masa de maiz', 'corn flour, masa harina, corn masa', 'pizza hojaldre pan galleta'),
  food('pasta', 'Espagueti', 60, 'pack', 'espagueti, espaguetti, spaghetti, spagueti, fideo, pasta, macarron, tallarin, codito, caracolito, fettuccini, penne', 'spaghetti, pasta, macaroni, noodle',
    'dental diente colgate sensodyne hojaldre instantaneo instant'),
  food('salsatomate', 'Salsa de tomate', 45, 'pack', 'salsa de tomate, salsa tomate, salsita de tomate, pasta de tomate, pure de tomate, tomate en pasta, salsa para pasta, salsa para espagueti, salsa ranchera, salsa naturas', 'tomato sauce, tomato paste, pasta sauce, marinara'),
  food('salsachina', 'Salsa china', 60, 'bulk', 'salsa china, salsa de soya, salsa soya, salsa de soja', 'soy sauce'),
  food('salsainglesa', 'Salsa inglesa', 60, 'bulk', 'salsa inglesa, salsa perrins', 'worcestershire sauce, worcestershire'),
  food('mayonesa', 'Mayonesa', 60, 'bulk', 'mayonesa', 'mayonnaise, mayo'),
  food('ketchup', 'Ketchup', 60, 'bulk', 'ketchup, catsup, salsa ketchup', 'ketchup'),
  food('mostaza', 'Mostaza', 60, 'bulk', 'mostaza', 'mustard'),
  food('consome', 'Consomé', 60, 'bulk', 'consome, consome de pollo, consome de res, consome de camaron, cubito, cubito de pollo, cubo de pollo, caldo de pollo, caldo de res, maggi, knorr', 'bouillon, chicken broth, chicken stock'),
  food('achiote', 'Achiote', 90, 'bulk', 'achiote, pasta de achiote', 'achiote'),
  food('aceite', 'Aceite', 35, 'bulk', 'aceite, aceite de oliva, aceite de maiz, aceite de girasol, aceite de soya, aceite de canola, aceite de aguacate, aceite de coco', 'oil', 'motor carro moto bebe corporal esencial johnson baby essential'),
  food('manteca', 'Manteca', 35, 'bulk', 'manteca, manteca de cerdo', 'lard, shortening'),
  food('sal', 'Sal', 90, 'bulk', 'sal, sal de mesa, sal de mar', 'salt', 'epsom andrews picot eno bath'),
  food('petitpois', 'Petit pois', 90, 'pack', 'petit pois, arveja, guisante, chicharo', 'pea', 'chick'),
  food('lechecoco', 'Leche de coco', 90, 'pack', 'leche de coco, leche coco, crema de coco', 'coconut milk, coconut cream'),
  food('aceituna', 'Aceitunas', 60, 'pack', 'aceituna', 'olive'),
  food('pasa', 'Pasas', 60, 'pack', 'pasa, uva pasa', 'raisin'),

  // What some dinners need besides food
  food('refresco', 'Refresco', 6, 'pack', 'refresco, gaseosa, coca cola, coca, pepsi', 'soda, coke, soft drink'),
  food('jugonaranja', 'Jugo de naranja', 6, 'pack', 'jugo de naranja, jugo naranja', 'orange juice'),
  food('carbon', 'Carbón', 30, 'pack', 'carbon', 'charcoal', 'activado activated'),
];

const byId = new Map(FOODS.map((f) => [f.id, f]));

export function foodById(id: string): Food | undefined {
  return byId.get(id);
}

/** What it's counted in, which says nothing about what it is: "libra de queso", "eggs 30". */
const MEASURES = new Set([
  'lb', 'lbs', 'libra', 'kg', 'kilo', 'g', 'gr', 'gramo', 'oz', 'onza', 'l', 'lt', 'ml', 'litro', 'galon', 'media', 'medio', 'un', 'una', 'docena', 'par',
  'carton', 'bolsa', 'paquete', 'caja', 'lata', 'bote', 'botella', 'frasco', 'sobre', 'tarro', 'barra', 'bandeja', 'unidad', 'uds', 'und', 'pieza', 'manojo', 'rollo', 'mano', 'cabeza', 'diente',
  'pound', 'dozen', 'bag', 'can', 'box', 'pack', 'bottle', 'bunch', 'large', 'small', 'of',
].flatMap((w) => [w, w + 's', w + 'es']));
const isMeasure = (word: string) => MEASURES.has(word) || /^\d+[a-z]{0,3}$/.test(word);

/** Whatever the food, with one of these it isn't what a recipe asks for. */
const NEVER = ['polvo', 'sabor', 'frito', 'frita', 'chip', 'snack', 'gato', 'perro', 'juguete', 'powder', 'flavor', 'flavored', 'fried'];
/** "Huevos de granja" are eggs and "pollo con hueso" is chicken; any other "de" or "con" makes a different thing. */
const SAME_DE = new Set(['gallina', 'granja', 'corral', 'patio', 'amor', 'vaca', 'res', 'cocina', 'casa', 'castilla', 'primera']);
const SAME_CON = new Set(['hueso', 'piel', 'cascara', 'sal', 'calcio', 'vitaminas', 'chile', 'loroco']);

const SPANISH = new Set(['de', 'del', 'con', 'sin', 'para', 'en', 'y']);

/** The same word, give or take a plural. */
function same(word: string, known: string): boolean {
  return word === known || word === known + 's' || word === known + 'es' || (known.endsWith('z') && word === known.slice(0, -1) + 'ces');
}

function changes(food: Food, others: string[]): boolean {
  return others.some((w) => NEVER.some((n) => same(w, n)) || food.not.some((n) => same(w, n)));
}

/** The food whose wording fits the most words, so "carne molida" isn't just "carne". */
function longest(words: string[], wordings: (f: Food) => string[][], from: (length: number) => number): { food: Food; length: number } | undefined {
  let best: { food: Food; length: number } | undefined;
  for (const f of FOODS) {
    for (const phrase of wordings(f)) {
      if (phrase.length <= (best?.length ?? 0) || phrase.length > words.length) continue;
      const start = from(phrase.length);
      if (phrase.every((p, i) => same(words[start + i], p))) best = { food: f, length: phrase.length };
    }
  }
  return best;
}

function inSpanish(words: string[]): Food | undefined {
  const found = longest(words, (f) => f.es, () => 0);
  if (!found) return undefined;
  const rest = words.slice(found.length);
  if (rest[0] === 'de' && rest[1] && !SAME_DE.has(rest[1]) && !isMeasure(rest[1])) return undefined;
  if (rest[0] === 'con' && rest[1] && !SAME_CON.has(rest[1])) return undefined;
  return changes(found.food, rest) ? undefined : found.food;
}

function inEnglish(words: string[]): Food | undefined {
  // "Semilla de cilantro" ends in cilantro, but it's Spanish.
  if (words.some((w) => SPANISH.has(w))) return undefined;
  const found = longest(words, (f) => f.en, (length) => words.length - length);
  return found && !changes(found.food, words.slice(0, -found.length)) ? found.food : undefined;
}

function read(name: string): Food | undefined {
  const words = name.split(' ');
  const last = words.length - 1;
  let from = 0;
  while (from < last && isMeasure(words[from])) from++;
  if (from > 0 && from < last && words[from] === 'de') from++;
  let to = last;
  while (to > from && isMeasure(words[to])) to--;
  // As written first: "mano de piedra" is a cut of beef, "mano de guineos" a bunch of bananas.
  const found = inSpanish(words) ?? inSpanish(words.slice(from)) ?? inEnglish(words.slice(from, to + 1));
  // Butter comes in bars and cream doesn't, so the measure can tell too.
  return found && !changes(found, words.slice(0, from)) ? found : undefined;
}

/** The same few dozen names come up in every trip, and every meal asks about all of them. */
const known = new Map<string, Food | undefined>();
const lines = new Map<string, Food[]>();

/** Which food a name talks about, however it was written, or undefined when it's none of the ones meals are made of. */
export function foodOf(name: string): Food | undefined {
  if (!known.has(name)) known.set(name, read(normalize(name)));
  return known.get(name);
}

/** All the foods in one line of a list: "tomate y cebolla" are two. */
export function foodsIn(name: string): Food[] {
  let foods = lines.get(name);
  if (!foods) {
    const found = name.split(/\s+(?:y|e|and)\s+/i).map(foodOf);
    // "Pan con jamón y queso" is a sandwich, not a piece of cheese.
    foods = found[0] ? found.filter((f) => f !== undefined) : [];
    lines.set(name, foods);
  }
  return foods;
}
