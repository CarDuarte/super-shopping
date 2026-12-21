/** Lowercase, strip accents and punctuation: "Plátanos (maduros)" -> "platanos maduros". */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const STOP = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'con', 'sin', 'para', 'por', 'en', 'y', 'un', 'una', 'the', 'of', 'and']);

/** Crude singular form so "huevos" matches "huevo" and "tomates" matches "tomate". */
function stem(word: string): string {
  if (word.length > 4 && word.endsWith('es') && !word.endsWith('ces')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s')) return word.slice(0, -1);
  return word;
}

export function tokens(s: string): string[] {
  return normalize(s).split(' ').filter((w) => w && !STOP.has(w)).map(stem);
}

/**
 * How well a short list entry ("leche entera") describes a full product name
 * ("Leche Entera Sula UHT 1 L"): the share of the entry's words found in the product. 0..1.
 */
export function matchScore(entry: string, product: string): number {
  const want = tokens(entry);
  if (!want.length) return 0;
  const have = tokens(product);
  let hit = 0;
  for (const w of want) {
    if (have.some((h) => h === w || (w.length >= 4 && h.startsWith(w)) || (h.length >= 4 && w.startsWith(h)))) hit++;
  }
  return hit / want.length;
}

/** Barcodes compare equal whether or not the scanner padded a UPC with a leading zero. */
export function sameEan(a?: string, b?: string): boolean {
  if (!a || !b) return false;
  return a.replace(/^0+/, '') === b.replace(/^0+/, '');
}

export function cleanEan(raw: string): string {
  return raw.replace(/\D/g, '');
}

/** Read a size out of a product name: "Leche Sula 946 ml" -> { amount: 0.946, unit: 'L' }. */
export function parseSize(name: string): { amount: number; unit: 'L' | 'kg' | 'un' } | null {
  // Keep decimal points (normalize() would strip them): "0,946 Lt" -> "0.946 lt".
  const n = name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/(\d),(\d)/g, '$1.$2');
  const pack = n.match(/(\d+)\s*(?:pack|pk|unidades|uds|und|un)\b/);
  const m = n.match(/(\d+(?:\.\d+)?)\s*(ml|l|lt|lts|litro|litros|g|gr|grs|gramos|kg|kilo|kilos|lb|lbs|libra|libras|oz|onz|onzas)\b/);
  if (m) {
    const v = parseFloat(m[1]);
    const u = m[2];
    if (u === 'ml') return { amount: v / 1000, unit: 'L' };
    if (['l', 'lt', 'lts', 'litro', 'litros'].includes(u)) return { amount: v, unit: 'L' };
    if (['g', 'gr', 'grs', 'gramos'].includes(u)) return { amount: v / 1000, unit: 'kg' };
    if (['kg', 'kilo', 'kilos'].includes(u)) return { amount: v, unit: 'kg' };
    if (['lb', 'lbs', 'libra', 'libras'].includes(u)) return { amount: v * 0.4536, unit: 'kg' };
    if (['oz', 'onz', 'onzas'].includes(u)) return { amount: v * 0.02835, unit: 'kg' };
  }
  if (pack) return { amount: parseInt(pack[1], 10), unit: 'un' };
  return null;
}

/**
 * Several things written in one go: "leche, huevos y pan", or a message pasted from a chat with one
 * per line. Bullets, numbering and who sent it are dropped.
 */
export function splitEntries(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split(/[\n\r;•]+/)) {
    const clean = line
      .replace(/^\s*\[[^\]]*\d[^\]]*\]\s*(?:[^:]{1,40}:)?/, '')
      .replace(/^\s*(?:[-*–—✓✔☐☑▪◦]|\[[ xX]?\]|\d{1,2}[.)](?=\s))\s*/, '');
    // A comma between digits is a decimal: "1,5 lb de queso".
    const parts = clean.split(/,(?!\d)/);
    // "leche, huevos y pan" ends in two things; "arroz y frijoles" on its own could be one.
    const last = parts.length > 1 ? parts.pop()!.split(/\s+(?:y|and)\s+/) : [];
    for (const part of [...parts, ...last]) if (/[\p{L}\d]/u.test(part)) out.push(part.trim().replace(/[.\s]+$/, ''));
  }
  return out;
}

/** Split "2 leche", "leche x2" or "leche" into a quantity and a name. */
export function parseEntry(text: string): { name: string; qty: number } {
  const t = text.trim().replace(/\s+/g, ' ');
  let m = t.match(/^(\d{1,2})\s*x?\s+(.+)$/i);
  if (m) return { qty: Math.max(1, parseInt(m[1], 10)), name: m[2] };
  m = t.match(/^(.+?)\s+x\s*(\d{1,2})$/i);
  if (m) return { qty: Math.max(1, parseInt(m[2], 10)), name: m[1] };
  return { qty: 1, name: t };
}
