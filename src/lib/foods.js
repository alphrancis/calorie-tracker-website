import { philippineDishes } from './philippines.js';
import { plainName } from './names.js';
import bundled from './foods.json'; // the mobile app's list, with fishball and pork BBQ corrected
import { packPhoto } from './pack.js';
import meals from './meals.json'; // extra meals, typical values per 100 g

const base = [...bundled, ...meals];
export const BUNDLED = [...base, ...philippineDishes(base)].map((f) => ({ ...f, source: 'bundled' }));
const byName = (a, b) => a.name.localeCompare(b.name);

/** Lower is closer: the plain food before dishes that contain it, whole words before parts of words. */
function rank(name, s) {
  const n = name.toLowerCase();
  if (n === s) return 0;
  const head = n.split(/[,(]/)[0]; // "white rice" in "White rice, cooked"
  const words = (head.includes(s) ? head : n).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return words.length + (n.startsWith(s) ? 0 : ` ${words.join(' ')}`.includes(` ${s}`) ? 0.5 : 50);
}
/** "Letchon" is a common spelling, so both sides are compared as "lechon". */
const plain = (t) => t.toLowerCase().replaceAll('letchon', 'lechon');
export function searchLocal(all, q, limit = 30) {
  const s = plain(q.trim());
  const words = plainName(s).split(' ').filter(Boolean);
  const found = all.filter((f) => plain(f.name).includes(s) ||
    (f.estimate && words.length && words.every(word => plainName(f.name).includes(word))));
  if (!s) return found.sort(byName).slice(0, limit);
  return found.map((f) => [f, rank(plain(f.name), s)]).sort(([a, x], [b, y]) => x - y || byName(a, b)).slice(0, limit).map(([f]) => f);
}
export function findByName(all, name) {
  const s = name.trim().toLowerCase();
  return all.find((f) => f.name.toLowerCase() === s);
}

const FIELDS = 'product_name,brands,nutriments,image_front_small_url';
async function getJson(url, ms) {
  const res = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`Online search failed (${res.status})`);
  return res.json();
}

/** Open Food Facts: the fast search service first, then the older endpoint. */
export async function searchOnline(q) {
  try {
    const p = new URLSearchParams({ q, page_size: '20', fields: FIELDS });
    return parseProducts((await getJson(`https://search.openfoodfacts.org/search?${p}`, 10000)).hits);
  } catch {
    const p = new URLSearchParams({ search_terms: q, search_simple: '1', json: '1', page_size: '20', fields: FIELDS });
    return parseProducts((await getJson(`https://world.openfoodfacts.org/cgi/search.pl?${p}`, 25000)).products);
  }
}

/** A packaged food by its barcode number, or null when Open Food Facts doesn't have it. */
export async function searchBarcode(code) {
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIELDS}`, { signal: AbortSignal.timeout(15000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Barcode lookup failed (${res.status})`);
  return parseProducts([(await res.json()).product ?? {}])[0] ?? null;
}
export const isBarcode = (s) => /^(\d{8}|\d{12,14})$/.test(s);

const num = (v) => {
  const n = typeof v === 'string' ? parseFloat(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};

export function parseProducts(products) {
  const out = [];
  for (const p of products ?? []) {
    const n = p.nutriments ?? {};
    const kcal = num(n['energy-kcal_100g']);
    const name = String(p.product_name ?? '').trim();
    if (kcal === null || kcal < 0 || !name) continue;
    // Comma-separated string (old API) or a list of tags like "xx:Oreo" (new API).
    const raw = Array.isArray(p.brands) ? p.brands[0] : p.brands?.split(',')[0];
    const brand = raw ? String(raw).replace(/^[a-z]{2}:/, '').trim() : '';
    const photo = packPhoto(p.image_front_small_url);
    out.push({
      name: (brand ? `${name} (${brand})` : name).slice(0, 300),
      kcal,
      protein: num(n.proteins_100g) ?? 0,
      carbs: num(n.carbohydrates_100g) ?? 0,
      fat: num(n.fat_100g) ?? 0,
      fiber: num(n.fiber_100g) ?? 0,
      sugar: num(n.sugars_100g) ?? 0,
      ...(photo && { photo }),
      source: 'openfoodfacts',
    });
  }
  return out;
}
