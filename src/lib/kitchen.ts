import { categorize } from './catalog';
import { foodById, foodOf, foodsIn, type Food } from './foods';
import { DUE, everyDays } from './insights';
import { normalize, parseSize } from './match';
import { forPeople, isInSeason, isListed, MEALS, mealsFor, type Ingredient, type Meal } from './meals';
import type { CategoryId, Item, Kitchen, Trip } from './types';

/**
 * What's probably at home, and what could be cooked with it tonight. Nobody keeps an inventory, so
 * it's a guess: from what was bought and how much, how long that kind of thing lasts, how often this
 * household buys it, and what either of them has said since. It never says more than "there",
 * "maybe" or "gone", and always what it rests on, so the screen can put it as the guess it is.
 */

const DAY = 86400000;
/** What was bought longer ago than this says nothing about today's kitchen, nor about how often it's bought now. */
const RECENT = 180 * DAY;
/** Days that fresh food keeps when it was bought frozen. */
const FROZEN = 45;
/** Past its usual time there may still be some left, until about this many times as long. */
const DOUBT = 1.75;
/** Days before it goes bad when something fresh becomes the thing to cook first. */
const SOON = 1.5;

export interface Stock {
  food: Food;
  /** The way they write it, or its plain name when they never have. */
  name: string;
  category: CategoryId;
  /** How many they took home the last time. */
  qty: number;
  status: 'there' | 'maybe' | 'gone';
  /** What the guess rests on: a purchase, someone's word, the cart, being back on the list, or the dinner that took it. */
  why: 'bought' | 'said' | 'cart' | 'list' | 'cooked';
  /** When that was. */
  at: number;
  /** Fresh and about to go bad. */
  soon: boolean;
  /** The dinner that took it. */
  meal?: Meal;
}

/** Days gone by on the calendar: last night was yesterday, however few hours ago. */
export function daysAgo(at: number, now: number): number {
  return Math.max(0, Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / DAY));
}

// ---------- what's at home ----------

/** Aisles nobody cooks from. */
const NOT_COOKED = new Set<CategoryId>(['drinks', 'snacks', 'cleaning', 'personal', 'baby', 'pets']);

function foodsOf(i: { name: string; productName?: string; category: CategoryId }): Food[] {
  const named = foodsIn(i.name);
  const foods = named.length || !i.productName ? named : foodsIn(i.productName);
  // "Papas Lay's" with the snacks or "Crema Nivea" with the soaps aren't what their names say.
  return foods.filter((f) => !NOT_COOKED.has(i.category) || categorize(f.name) === i.category);
}

interface Bought {
  at: number;
  name: string;
  category: CategoryId;
  qty: number;
  /** All of it together, when the name says a size: two bags of "Arroz 5 lb" are ten pounds. */
  amount: number;
  unit: string;
  frozen: boolean;
}

let latest: { trips: Trip[]; day: string; bought: Map<string, Bought[]> } | null = null;

/** Every time each food was bought lately, oldest first. Worked out again only when there's a new trip, or a new day. */
function purchases(trips: Trip[], now: number): Map<string, Bought[]> {
  const day = new Date(now).toDateString();
  if (latest?.trips === trips && latest.day === day) return latest.bought;
  const all = new Map<string, Bought[]>();
  for (const t of trips.filter((t) => now - t.date < RECENT).sort((a, b) => a.date - b.date)) {
    for (const i of t.items) {
      const size = parseSize(i.name);
      const one: Bought = {
        at: t.date, name: i.name, category: i.category, qty: i.qty, amount: i.qty * (size?.amount ?? 1), unit: size?.unit ?? '',
        frozen: i.category === 'frozen' || /congelad|frozen/.test(normalize(`${i.name} ${i.productName ?? ''}`)),
      };
      for (const { id } of foodsOf(i)) {
        const times = all.get(id) ?? [];
        const last = times[times.length - 1];
        // Two stores in one afternoon, or two brands in one cart, are one purchase.
        if (last && t.date - last.at < DAY / 2) times[times.length - 1] = { ...one, qty: last.qty + one.qty, amount: last.unit === one.unit ? last.amount + one.amount : one.amount };
        else times.push(one);
        all.set(id, times);
      }
    }
  }
  latest = { trips, day, bought: all };
  return all;
}

/** How many days the last purchase should be around for. */
function lastsFor(food: Food, times: Bought[]): number {
  const last = times[times.length - 1];
  const earlier = times.slice(0, -1);
  const usual = food.kind === 'fresh' && last.frozen ? Math.max(food.days, FROZEN) : food.days;
  // The more often they've bought it, the more their own rhythm says and the less what's usual does.
  const every = everyDays(times.map((t) => t.at));
  const trust = earlier.length / (earlier.length + 1);
  const days = every === null ? usual : every * DUE * trust + usual * (1 - trust);
  // Twice as much as other times lasts twice as long. With nothing to compare to, only packs can be counted.
  const alike = earlier.filter((t) => t.unit === last.unit);
  const much = alike.length ? last.amount / (alike.reduce((s, t) => s + t.amount, 0) / alike.length) : food.kind === 'pack' || last.unit ? last.qty : 1;
  // Fresh food goes bad no matter how much there is of it, and the rest isn't for ever either.
  return Math.min(days * Math.min(2, Math.max(0.5, much)), food.kind === 'fresh' ? usual : usual * 2);
}

/** How many of a food a meal takes, or of what stands in for it. What every kitchen has doesn't run out in one dinner. */
function takes(meal: Meal, food: Food): number {
  return meal.items.filter((i) => {
    const wanted = i.staple ? undefined : foodOf(i.name);
    return wanted && (wanted.id === food.id || wanted.like?.includes(food.id));
  }).reduce((s, i) => s + i.qty, 0);
}

/** The latest dinner that finished what there was of a food, if any has since it came into the house. */
function finishedBy(food: Food, since: number, packs: number, cooked: Record<string, number>): Meal | undefined {
  if (food.kind === 'bulk') return undefined;
  const meals = MEALS.filter((m) => cooked[m.id] > since && takes(m, food) > 0);
  const left = food.kind === 'pack' ? packs - meals.reduce((s, m) => s + takes(m, food), 0) : 0;
  return left > 0 ? undefined : meals.sort((a, b) => cooked[b.id] - cooked[a.id])[0];
}

/** Everything there's something to say about, by food: bought lately, in the cart, or spoken for by someone. */
export function atHome(trips: Trip[], items: Item[], kitchen: Kitchen | undefined, now: number): Map<string, Stock> {
  const bought = purchases(trips, now);
  const { out = {}, has = {}, cooked = {} } = kitchen ?? {};
  const cart = new Map<string, Item>();
  const list = new Map<string, Item>();
  for (const i of items) for (const f of foodsOf(i)) (i.checked ? cart : list).set(f.id, i);

  const home = new Map<string, Stock>();
  for (const id of new Set([...bought.keys(), ...cart.keys(), ...Object.keys(out), ...Object.keys(has)])) {
    const food = foodById(id);
    // The other phone may have a newer version that knows more foods.
    if (!food) continue;
    const times = bought.get(id);
    const last = times?.[times.length - 1];
    const inCart = cart.get(id);
    const written = last ?? inCart;
    const put = (status: Stock['status'], why: Stock['why'], at: number, extra: Partial<Stock> = {}) =>
      home.set(id, { food, name: written?.name ?? food.name, category: written?.category ?? categorize(food.name), qty: written?.qty ?? 1, status, why, at, soon: false, ...extra });

    const saidOut = out[id] ?? 0;
    const saidHas = has[id] ?? 0;
    const since = Math.max(last?.at ?? 0, saidHas);
    const fromTrip = last !== undefined && last.at >= saidHas;
    const meal = finishedBy(food, since, fromTrip ? last.qty : 1, cooked);

    // Whatever was said, it'll be there tonight.
    if (inCart) put('there', 'cart', inCart.checkedAt ?? now);
    else if (meal && cooked[meal.id] > saidOut) put('gone', 'cooked', cooked[meal.id], { meal });
    else if (saidOut > 0 && saidOut >= since) put('gone', 'said', saidOut);
    else if (since > 0) {
      const lasts = fromTrip ? lastsFor(food, times!) : food.days;
      const age = Math.max(0, now - since) / DAY;
      const status = age <= lasts ? 'there' : age <= lasts * DOUBT + 1 ? 'maybe' : 'gone';
      const wanted = list.get(id);
      // Nobody puts the rice on the list with a full jar at home.
      if (status === 'there' && wanted && wanted.createdAt > since) put('maybe', 'list', since);
      else put(status, fromTrip ? 'bought' : 'said', since, { soon: status === 'there' && fromTrip && food.kind === 'fresh' && !last.frozen && age >= food.days - SOON });
    }
  }
  return home;
}

/** What can be cooked for dinner this time of year. */
function dinnersIn(now: number): Meal[] {
  return mealsFor(new Date(now).getMonth() + 1).filter((m) => m.minutes);
}

/** What there's something to say about and could go into one of those dinners. Whether there's coffee is no help with that. */
export function shelf(home: Map<string, Stock>, now: number): Stock[] {
  const useful = new Set(dinnersIn(now).flatMap((m) => m.items).flatMap((i) => {
    const food = foodOf(i.name);
    return food ? [food.id, ...(food.like ?? [])] : [];
  }));
  return [...home.values()].filter((s) => useful.has(s.food.id));
}

// ---------- what to cook ----------

export interface Need extends Ingredient {
  food?: Food;
  status: 'there' | 'maybe' | 'missing';
  /** What there is of it, or was. Nothing when it was never bought, or is just taken for granted. */
  stock?: Stock;
  /** On the list or in the cart already. */
  listed: boolean;
}

export interface Dinner {
  meal: Meal;
  needs: Need[];
  missing: Need[];
  maybe: Need[];
}

const SURE = { there: 2, maybe: 1, gone: 0 };

/** Everything a meal needs for so many people, and whether it's at home. */
export function needsOf(meal: Meal, people: number, home: Map<string, Stock>, items: Item[]): Need[] {
  const listed = items.map((i) => i.name);
  return forPeople(meal, people).map((i) => {
    const food = foodOf(i.name);
    // The thing itself, unless what there is of it is something that does the same job.
    const stock = food && [food.id, ...(food.like ?? [])].map((id) => home.get(id)).filter((s) => s !== undefined)
      .reduce<Stock | undefined>((best, s) => (best && SURE[best.status] >= SURE[s.status] ? best : s), undefined);
    return { ...i, food, stock, status: i.staple ? staple(i.name, stock, items) : !stock || stock.status === 'gone' ? 'missing' : stock.status, listed: isListed(i.name, listed) };
  });
}

/** Oil and salt are at home, however long ago they were bought, until someone says they aren't or puts them on the list. */
function staple(name: string, stock: Stock | undefined, items: Item[]): Need['status'] {
  if (stock?.why === 'said' && stock.status === 'gone') return 'missing';
  if (stock?.status === 'there') return 'there';
  return stock?.why === 'list' || isListed(name, items.filter((i) => !i.checked).map((i) => i.name)) ? 'maybe' : 'there';
}

/** What there is for a need: the thing itself or, once that's gone, what does its job. */
export function meetsIt({ food, stock }: Need): Food | undefined {
  return stock && stock.status !== 'gone' ? stock.food : food;
}

/** What still has to go on the list. */
export function toBuy(needs: Need[]): Need[] {
  return needs.filter((n) => n.status === 'missing' && !n.listed);
}

export interface Plan {
  /** Nothing missing, as far as anyone can tell. */
  ready: Dinner[];
  /** One or two things short. */
  close: Dinner[];
  rest: Dinner[];
  /** Already cooked today, and yesterday: not tonight again. */
  today: Meal[];
  yesterday: Meal[];
}

/** A number from 0 to 1 that's different every day for every meal, and the same on both phones. */
function draw(meal: Meal, now: number): number {
  let h = 7;
  for (const c of new Date(now).toDateString() + meal.id) h = (h * 31 + c.charCodeAt(0)) % 9973;
  return h / 9973;
}

/** What makes a dinner a better idea than another one that's just as possible. */
function appeal({ meal, needs, maybe }: Dinner, ago: number, now: number): number {
  const date = new Date(now);
  const weekday = date.getDay() >= 1 && date.getDay() <= 4;
  return (
    // What's about to go bad gets cooked first, whatever the toss-up says.
    Math.min(2, needs.filter((n) => n.stock?.soon).length) * 2.5
    - maybe.length
    // Nobody makes nacatamales on a Tuesday night.
    - Math.min(5, Math.max(0, meal.minutes! - 30) / (weekday ? 15 : 45))
    - Math.max(0, 8 - ago) / 2
    + (isInSeason(meal, date.getMonth() + 1) ? 1 : 0)
    // Otherwise it's a toss-up, so it isn't the same idea every day.
    + draw(meal, now) * 2
  );
}

/** Tonight's possible dinners: what can be made now, then what's nearly there, then the rest, the best ideas first. */
export function planDinners(home: Map<string, Stock>, items: Item[], kitchen: Kitchen | undefined, people: number, now: number): Plan {
  const ago = (m: Meal) => { const at = kitchen?.cooked?.[m.id]; return at ? daysAgo(at, now) : Infinity; };
  const dinners = dinnersIn(now).filter((m) => ago(m) > 1).map((meal): Dinner => {
    const needs = needsOf(meal, people, home, items);
    return { meal, needs, missing: needs.filter((n) => n.status === 'missing'), maybe: needs.filter((n) => n.status === 'maybe') };
  });
  // Two things to go and check is fine. With more, chances are some of them are gone.
  const short = (d: Dinner) => d.missing.length + Math.max(0, d.maybe.length - 2);
  const score = new Map(dinners.map((d) => [d, appeal(d, ago(d.meal), now)]));
  dinners.sort((a, b) => short(a) - short(b) || score.get(b)! - score.get(a)!);
  return {
    ready: dinners.filter((d) => short(d) === 0),
    close: dinners.filter((d) => short(d) === 1 || short(d) === 2),
    rest: dinners.filter((d) => short(d) > 2),
    today: MEALS.filter((m) => ago(m) === 0),
    yesterday: MEALS.filter((m) => ago(m) === 1),
  };
}

/** The foods to ask about first: as far as anyone knows they aren't there, and with them the most dinners would be. */
export function worthAsking({ close, rest }: Plan, limit: number): Food[] {
  const worth = new Map<Food, number>();
  for (const d of [...close, ...rest]) for (const { food } of d.missing) if (food) worth.set(food, (worth.get(food) ?? 0) + 1 / d.missing.length);
  return [...worth].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([food]) => food);
}
