import { useEffect, useState } from 'react';
import { isBarcode } from './foods.js';
import { plainName } from './names.js';

/** Turns the compact rows of products.json into foods. liquid means it is measured in ml. */
export const unpack = (rows) => rows.map(([name, kcal, protein, carbs, fat, fiber, sugar, serving, liquid, code]) => ({
  name, kcal, protein, carbs, fat, fiber, sugar, ...(serving && { serving }), ...(liquid && { liquid: true }), code, source: 'packaged', plain: plainName(name),
}));

let loading;
/** Products sold in the Philippines. The file is large, so it is only fetched by the screens that search foods. */
const load = () => (loading ??= import('../data/ph-products/products.json').then((m) => unpack(m.default)).catch((e) => { loading = null; throw e; }));
/** null while loading, and an empty list when it could not be loaded. */
export function useProducts() {
  const [list, setList] = useState(null);
  useEffect(() => {
    let gone = false;
    load().catch(() => []).then((l) => { if (!gone) setList(l); });
    return () => { gone = true; };
  }, []);
  return list;
}

const digits = (code) => code.replace(/^0+/, '');
/** Finds products by barcode, or by words in any order: "lucky me canton". Leaves out names already in `listed`. */
export function searchProducts(list, q, listed = [], limit = 30) {
  const words = plainName(q).split(' ').filter(Boolean);
  if (!list || q.trim().length < 2 || !words.length) return [];
  if (isBarcode(q.trim())) return list.filter((p) => digits(p.code) === digits(q.trim()));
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
