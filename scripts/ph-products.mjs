// Rebuilds src/data/ph-products/products.json from the nightly Open Food Facts export (1.6 GB, read as a stream and not saved).
//   node scripts/ph-products.mjs             download and rebuild
//   node scripts/ph-products.mjs rows.tsv    rebuild from a saved export with the same columns
import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import { aliases, plainName } from '../src/lib/names.js';
import { packPhoto } from '../src/lib/pack.js';
import { tablespoon } from '../src/lib/spoons.js';

const EXPORT = 'https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz';
const at = (p) => new URL(`../src/${p}`, import.meta.url);

async function* lines(file) {
  let from;
  if (file) from = createReadStream(file);
  else {
    const res = await fetch(EXPORT, { headers: { 'User-Agent': 'CalorieTracker/1.0' } });
    if (!res.ok) throw new Error(`Open Food Facts answered ${res.status}`);
    const body = Readable.fromWeb(res.body), unzip = createGunzip();
    body.on('error', (e) => unzip.destroy(e));
    from = body.pipe(unzip);
  }
  const text = new TextDecoder();
  let rest = '';
  for await (const chunk of from) {
    const list = (rest + text.decode(chunk, { stream: true })).split('\n');
    rest = list.pop();
    yield* list;
  }
  if (rest) yield rest;
}

const tight = (s) => plainName(s).replaceAll(' ', '');
const FOREIGN = /[^\u0000-\u024f\u1e00-\u22ff]+/g; // scripts other than Latin
const SIZE = /\s*[([]?\b(\d+\s?x\s?)?\d+([.,]\d+)?\s?(g|gm|grams?|kg|ml|l|liters?|cl|oz|fl\.? ?oz|pcs?|ct)\b\.?[)\]]?/gi;
function clean(text) {
  let s = text.replaceAll('&quot;', '"').replaceAll('&amp;', '&').replace(/&#?\w+;/g, ' ').replace(FOREIGN, ' ').replace(/\([a-z]{0,3}\)/gi, ' ')
    .replace(SIZE, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–—,.*/|]+|[\s\-–—,*/|]+$/g, '');
  s = s.replace(/^\(([^)]*)\)/, '$1').trim();
  // Names in one case read badly in a list.
  if (s === s.toLowerCase() || (s === s.toUpperCase() && s.length > 4)) s = s.toLowerCase().replace(/(^|[\s(/-])\p{L}/gu, (c) => c.toUpperCase());
  return s;
}

/** A product as { name, kcal, …, serving, liquid, code }, or the reason it is left out. */
function read(p) {
  const n = (k) => (p[`${k}_100g`] ? Number(p[`${k}_100g`]) : null);
  const [kcal, protein, carbs, fat] = ['energy-kcal', 'proteins', 'carbohydrates', 'fat'].map(n);
  if ([kcal, protein, carbs, fat].some((v) => v === null || !(v >= 0))) return 'no complete nutrition facts';
  const title = clean(p.product_name ?? '');
  if ((title.match(/\p{L}/gu) ?? []).length < 3 || title.length > 90 || /^(lm |loading|test\b)|corporation$|http/i.test(title)) return 'no usable name';
  const kind = p.categories_tags ?? '';
  if (/supplement|pet-food|non-food|creatine/.test(kind) || /\b(creatine|supplement|capsules?|multivitamins?)\b/i.test(title)) return 'not a food';
  const alcohol = /alcoholic-beverages|beers|wines|spirits/.test(kind) && !/non-alcoholic|alcohol-free/.test(kind);
  const energy = 4 * protein + 4 * carbs + 9 * fat;
  if (p.data_quality_errors_tags || kcal > 905 || protein + carbs + fat > 102) return 'impossible numbers';
  if (alcohol ? kcal > 350 || kcal < energy - 25 : Math.abs(kcal - energy) > Math.max(25, 0.25 * kcal)) return 'calories do not fit the nutrients';

  const ml = /\d\s*(ml|cl|l|fl\.? ?oz)\b/i, size = Number(p.serving_quantity) || 0;
  const drink = /(^|,)en:beverages(,|$)/.test(kind) && kcal <= 150;
  const liquid = !/\bpowder(ed)?\b/i.test(title) && (drink || ml.test(p.serving_size) || (ml.test(p.quantity) && !/\d\s*g/i.test(p.serving_size)));
  // Typical slip: the numbers for a whole bottle entered as if they were for 100 ml.
  if (liquid && size >= 150 && kcal > 110 && !alcohol && !/ice cream|sandwich|cone/i.test(title + kind)) return 'numbers for the whole bottle';
  const light = /\b(zero|diet|light|lite|no sugar|sugar[- ]?free|unsweetened)\b/i.test(title);
  if (kcal === 0 && !(liquid && (light || /\b(water|vinegar|tea|coffee)\b/i.test(title)) && !/ice cream/i.test(title))) return 'no calories';
  if (kcal > 25 && /\b(zero|diet|coke light|pepsi light)\b/i.test(title) && liquid && !/milk|cream|yogh?urt|added/i.test(title)) return 'a diet drink with the calories of the sweet one';
  // Another slip: the numbers for one pack. Chips, crackers and the like are dry, so 100 g has at least 60 g of nutrients.
  const dry = /\b(chips|crackers?|sky ?flakes|biscuits?|cookies|wafers?|popcorn|crisps|pretzels|chicharon|cracklings|cereal|peanuts|cashews|almonds)\b/i.test(title) || /en:(crackers|biscuits|crisps|corn-chips|potato-crisps|popcorn|dry-biscuits|nuts)(,|$)/.test(kind);
  if (dry && !liquid && protein + carbs + fat + (n('fiber') ?? 0) < 60 && (/\bsky ?flakes\b/i.test(title) || !/\b(cream|milk|butter|sauce|cake|spread|dough|yogh?urt|chicken|pork|fish|fries|curry|bread)\b/i.test(title))) return 'numbers for one pack';

  const brand = clean((p.brands ?? '').split(',')[0].replace(/\(.*/, ''));
  const named = !brand || tight(title).includes(tight(brand)) ? title : `${title} (${brand})`;
  // Printed per 100 ml, but foods are kept per 100 g. Only oil, honey and the like differ.
  const spoon = liquid ? tablespoon({ name: named, kcal }) : null;
  const k = spoon > 12 ? 15 / spoon : 1; // lighter spoons are powders
  const r = (v, most = 100) => Math.min(most, Math.round((v ?? 0) * k * 10) / 10);
  return {
    title, brand, scans: Number(p.unique_scans_n) || 0, changed: Number(p.last_modified_t) || 0,
    row: [named, r(kcal, 900), r(protein), r(carbs), r(fat), r(n('fiber')), r(n('sugars')), size >= 1 && size <= 600 ? Math.round((size / k) * 10) / 10 : 0, liquid ? 1 : 0, p.code, packPhoto(p.image_small_url)?.split('/')[1] ?? ''],
  };
}

const json = (p) => JSON.parse(readFileSync(at(p), 'utf8'));
const listed = new Set([...json('lib/foods.json'), ...json('lib/meals.json')].flatMap((f) => aliases(f.name)));
const best = new Map(), left = {};
const skip = (why) => { left[why] = (left[why] ?? 0) + 1; };
let head;
for await (const line of lines(process.argv[2])) {
  if (!head) { head = line.split('\t'); continue; }
  if (!line.includes('en:philippines')) continue;
  const cells = line.split('\t'), p = Object.fromEntries(head.map((k, i) => [k, cells[i]]));
  if (!p.countries_tags?.split(',').includes('en:philippines')) continue;
  const x = read(p);
  if (typeof x === 'string') { skip(x); continue; }
  // The app's own list already has it: same name, and no brand or a brand that is part of the name.
  const plain = plainName(x.title);
  if (listed.has(plainName(x.row[0])) || (listed.has(plain) && (!x.brand || plain.includes(plainName(x.brand))))) { skip('already in the food list'); continue; }
  const key = tight(x.row[0]), had = best.get(key);
  if (had) skip('duplicate');
  if (!had || x.scans > had.scans || (x.scans === had.scans && x.changed > had.changed)) best.set(key, x);
}
// "Coke Mismo" and "Coke Mismo (Coca Cola)" with about the same calories are one product.
for (const [key, x] of best) {
  const twin = best.get(tight(x.title));
  if (twin && twin !== x && Math.abs(twin.row[1] - x.row[1]) <= 0.1 * x.row[1]) { best.delete(key); skip('duplicate'); }
}
// Products in the list that this did not find were picked by hand (Philippine barcodes without a country, imported brands,
// and a few with values from another source, see the README), so they stay.
const fresh = [...best.values()].map((x) => x.row), codes = new Set(fresh.map((r) => r[9])), names = new Set(fresh.map((r) => tight(r[0])));
const kept = json('data/ph-products/products.json').filter((r) => !codes.has(r[9]) && !names.has(tight(r[0])));
const rows = [...fresh, ...kept].sort((a, b) => (a[0] < b[0] ? -1 : 1));
if (fresh.length < 1000) throw new Error(`Only ${fresh.length} products found, so the old file is kept.`);
writeFileSync(at('data/ph-products/products.json'), `[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
console.log(`${rows.length} products saved. Left out:`, left);
