import portions from '../data/ph-products/label-portions.json';
import { fromPortion } from './philippines.js';
import { useEffect, useState } from 'react';
import { isBarcode } from './foods.js';
import { plainName } from './names.js';

/** Turns the compact rows of products.json into foods. liquid means it is measured in ml. photos: barcode → a better photo than its own, or the only one. */
export const unpack = (rows, photos = {}) => rows.map(([name, kcal, protein, carbs, fat, fiber, sugar, serving, liquid, code, img]) => ({
  name, kcal, protein, carbs, fat, fiber, sugar, ...(serving && { serving }), ...(liquid && { liquid: true }), code, photo: photos[code]?.replace('off:', '') ?? (img ? `${code}/${img}` : undefined), source: 'packaged', plain: plainName(name),
}));

// Label records without a verified barcode are searchable by name only.
export const localPacks = portions.map(row => ({
  ...fromPortion(row), source: 'packaged', plain: plainName(row.name),
}));

const photos = import.meta.glob('../data/food-photos/product-photos.json', { import: 'default' });
let loading;
/** Products sold in the Philippines. The file is large, so it is only fetched by the screens that search foods. */
export const loadProducts = () => (loading ??= Promise.all([import('../data/ph-products/products.json'), Object.values(photos)[0]?.().catch(() => {})]).then(([m, p]) => [...unpack(m.default, p), ...localPacks]).catch((e) => { loading = null; throw e; }));
/** null while loading, and an empty list when it could not be loaded. */
export function useProducts() {
  const [list, setList] = useState(null);
  useEffect(() => {
    let gone = false;
    loadProducts().catch(() => []).then((l) => { if (!gone) setList(l); });
    return () => { gone = true; };
  }, []);
  return list;
}

const digits = (code) => code.replace(/^0+/, '');
let fixed;
/** The checked photo for a pack photo that came from a logged entry or an online search. The same photo when there is no other. */
export async function checkedPhoto(photo) {
  const code = /^~?(\d+)\//.exec(photo)?.[1];
  if (!code) return photo;
  fixed ??= Promise.resolve(Object.values(photos)[0]?.()).then((all) => new Map(Object.entries(all ?? {}).map(([c, p]) => [digits(c), p.replace('off:', '')]))).catch(() => { fixed = null; });
  const better = (await fixed)?.get(digits(code)) ?? photo;
  return photo[0] === '~' && better[0] !== '~' ? `~${better}` : better; // borrowed from another product, so it still says so
}
/** Finds products by barcode, or by words in any order: "lucky me canton". Leaves out names already in `listed`. */
export function searchProducts(list, q, listed = [], limit = 30) {
  const words = plainName(q).split(' ').filter(Boolean);
  if (!list || q.trim().length < 2 || !words.length) return [];
  if (isBarcode(q.trim())) return list.filter((p) => p.code && digits(p.code) === digits(q.trim()));
  const found = [];
  for (const p of list) {
    if (!words.every((w) => p.plain.includes(w))) continue;
    const text = ` ${p.plain} `;
    // Whole words first, then starts of words, then parts of words. Shorter names win a tie.
    const score = words.reduce((a, w) => a + (text.includes(` ${w} `) ? 0 : text.includes(` ${w}`) ? 20 : 200), p.plain.startsWith(words[0]) ? 0 : 3);
    found.push([score + p.plain.split(' ').length, p]);
  }
  const names = new Set(listed.map((f) => plainName(f.name)));
  return found.filter(([, p]) => !names.has(p.plain)).sort(([a, x], [b, y]) => a - b || x.name.localeCompare(y.name)).slice(0, limit).map(([, p]) => p);
}
