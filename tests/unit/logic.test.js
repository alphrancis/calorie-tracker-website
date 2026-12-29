// Same cases as the Flutter app's test/widget_test.dart, plus website-only logic.
import { overRecord, fastStatus, fitsIn, monthDays, recentFoods, resize, toCsv } from '../../src/lib/extras.js';
import { describe, expect, test } from 'vitest';
import { bmr, dailyLimit, forGrams, guessMeal, macroTargets, maintenance, rescale, share } from '../../src/lib/calc.js';
import { addDays, computeStreak, weekOf } from '../../src/lib/dates.js';
import { BUNDLED, findByName, isBarcode, parseProducts, searchLocal } from '../../src/lib/foods.js';
import { amount, measure, per100, startAmount, tablespoon } from '../../src/lib/spoons.js';
import rows from '../../src/data/ph-products/products.json';
import { checkedPhoto, searchProducts, unpack } from '../../src/lib/products.js';
import { strength } from '../../src/lib/password.js';
import { existsSync } from 'node:fs';
import { packPhoto, packUrl } from '../../src/lib/pack.js';
import { PHOTOS, foodPhoto, readPhoto } from '../../src/lib/photos.js';
import { parseLabel, parseResponse } from '../../src/lib/gemini-request.js';

const male = { age: 30, sex: 'male', heightCm: 180, weightKg: 80, activity: 'moderate', goal: 'lose', manualMaintenance: null };

describe('calorie calculation matches the app', () => {
  test('BMR, maintenance and limit', () => {
    expect(bmr(male)).toBe(1780);
    expect(maintenance(male)).toBe(2759);
    expect(dailyLimit(male)).toBe(2259);
  });
  test('manual maintenance overrides the formula', () => {
    expect(dailyLimit({ ...male, sex: 'female', goal: 'maintain', manualMaintenance: 1900 })).toBe(1900);
  });
  test('floor never exceeds maintenance', () => {
    const p = { age: 70, sex: 'female', heightCm: 150, weightKg: 40, activity: 'sedentary', goal: 'lose' };
    expect(maintenance(p)).toBe(992);
    expect(dailyLimit(p)).toBe(992);
    expect(dailyLimit({ ...male, manualMaintenance: 1400 })).toBe(1400);
  });
  test('macros add up to the limit, even for heavy users', () => {
    for (const weightKg of [50, 80, 150, 220]) {
      const p = { age: 40, sex: 'female', heightCm: 160, weightKg, activity: 'sedentary', goal: 'lose' };
      const m = macroTargets(p);
      expect(Math.abs(m.protein * 4 + m.carbs * 4 + m.fat * 9 - dailyLimit(p))).toBeLessThan(1);
      expect(m.carbs).toBeGreaterThan(0);
    }
  });
  test('portions and meal guess', () => {
    expect(forGrams({ kcal: 130, protein: 2.7, carbs: 28.2, fat: 0.3 }, 250).kcal).toBeCloseTo(325);
    expect([8, 12, 16, 19, 23].map(guessMeal)).toEqual(['breakfast', 'lunch', 'snack', 'dinner', 'snack']);
  });
  test('rescale keeps proportions and hits the weighed total', () => {
    const r = rescale([{ grams: 100 }, { grams: 300 }], 200);
    expect(r.map((i) => i.grams)).toEqual([50, 150]);
    expect(rescale([{ grams: 0 }, { grams: 0 }], 100).map((i) => i.grams)).toEqual([50, 50]);
  });
});

test('dates: week starts Sunday, streak survives an empty today', () => {
  expect(weekOf('2026-12-23')).toEqual(['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26']);
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(computeStreak(new Set(['2026-12-21', '2026-12-22']), '2026-12-23')).toBe(2);
  expect(computeStreak(new Set(['2026-12-20', '2026-12-23']), '2026-12-23')).toBe(1);
  expect(computeStreak(new Set(), '2026-12-23')).toBe(0);
});

test('food search', () => {
  expect(searchLocal(BUNDLED, 'ADOBO').length).toBeGreaterThan(0);
  expect(searchLocal(BUNDLED, '')).toHaveLength(30);
  expect(searchLocal(BUNDLED, 'rice').map((f) => f.name)).toContain('White rice, cooked');
  expect(searchLocal(BUNDLED, 'chicken adobo')[0].name).toBe('Chicken adobo');
  expect(findByName(BUNDLED, ' afritada ').kcal).toBe(140);
  // The label says 27 kcal per sachet.
  const [sachet] = searchLocal(BUNDLED, 'shepu appu');
  expect((sachet.kcal * sachet.serving) / 100).toBe(27);
  const r = parseProducts([
    { product_name: 'Cookie', brands: ['xx:Oreo'], nutriments: { 'energy-kcal_100g': 480, fat_100g: '20' } },
    { product_name: 'Chips', brands: 'Piattos,Jack', nutriments: { 'energy-kcal_100g': 500 } },
    { product_name: 'No data', nutriments: {} },
  ]);
  expect(r.map((f) => f.name)).toEqual(['Cookie (Oreo)', 'Chips (Piattos)']);
  expect(r[0].fat).toBe(20);
});

test('parses Gemini answers, including code fences', () => {
  const body = (text) => ({ candidates: [{ content: { parts: [{ text }] } }] });
  const json = '{"foods":[{"name":"Chicken adobo","grams":150,"kcal_per_100g":190},{"name":"x","grams":0}]}';
  expect(parseResponse(body(json))).toMatchObject([{ name: 'Chicken adobo', grams: 150, kcal: 190, fat: 0 }]);
  expect(parseResponse(body('```json\n' + json + '\n```'))).toHaveLength(1);
  expect(parseResponse(body('{"foods":[]}'))).toEqual([]);
  expect(parseResponse(body('[null,{"name":"Rice","grams":100}]'))).toHaveLength(1);
  const doubt = '{"foods":[{"name":"Dinuguan","grams":120,"could_be":[{"name":"Kilawin","kcal_per_100g":"150"},null,{"kcal_per_100g":5}]},{"name":"Rice","grams":90,"could_be":"no"}]}';
  expect(parseResponse(body(doubt)).map((f) => f.couldBe)).toEqual([[{ name: 'Kilawin', kcal: 150, protein: 0, carbs: 0, fat: 0 }], []]);
  // No calories is not the same as 0 kcal.
  const gaps = '{"foods":[{"name":"Cola","grams":200,"could_be":[{"name":"Diet cola","kcal_per_100g":0},{"name":"Kilawin"},{"name":"Tea","kcal_per_100g":""}]}]}';
  expect(parseResponse(body(gaps))[0].couldBe.map((o) => o.kcal)).toEqual([0, null, null]);
  expect(() => parseResponse({ promptFeedback: { blockReason: 'SAFETY' } })).toThrow(/no answer/);
  expect(() => parseResponse(body('{"foods":{}}'))).toThrow(/unreadable/);
  expect(() => parseResponse(body('sorry'))).toThrow(/unreadable/);
});

test('recent foods are distinct and newest first', () => {
  const e = (foodName, grams) => ({ foodName, grams });
  const days = { '2026-12-21': [e('Rice', 100)], '2026-12-22': [e('Egg', 50), e('rice', 200)] };
  expect(recentFoods(days).map((x) => [x.foodName, x.grams])).toEqual([['rice', 200], ['Egg', 50]]);
  expect(recentFoods(days, 1)).toHaveLength(1);
});

test('CSV export quotes text and defuses formulas', () => {
  const csv = toCsv({ '2026-12-22': [{ meal: 'lunch', foodName: '=1+"a"', grams: 100, kcal: 130.04, protein: 2, carbs: 28, fat: 0 }] });
  expect(csv.split('\r\n')[1]).toBe('"2026-12-22","lunch","\'=1+""a""","100","130","2","28","0"');
});

test('suggestions fit in the calories left and change with the seed', () => {
  const a = fitsIn(BUNDLED, 400, 0), b = fitsIn(BUNDLED, 400, 1);
  expect(a).toHaveLength(3);
  for (const { food, grams } of [...a, ...b]) expect((food.kcal * grams) / 100).toBeLessThanOrEqual(400);
  expect(a.map((x) => x.food.name)).not.toEqual(b.map((x) => x.food.name));
  expect(fitsIn(BUNDLED, 10)).toEqual([]);
  expect(fitsIn(BUNDLED, -50)).toEqual([]);
});

test('editing grams scales every nutrient', () => {
  expect(resize({ foodName: 'Rice', grams: 100, kcal: 130, protein: 2, carbs: 28, fat: 1 }, 250)).toEqual({ foodName: 'Rice', grams: 250, kcal: 325, protein: 5, carbs: 70, fat: 2.5 });
});

test('fast timer, month grid and barcode check', () => {
  expect(fastStatus({ start: 0, hours: 12 }, 6.5 * 3600e3)).toMatchObject({ text: '6h 30m', done: false });
  expect(fastStatus({ start: 0, hours: 12 }, 12 * 3600e3)).toMatchObject({ part: 1, done: true });
  const dec = monthDays(2026, 11); // 1 December 2026 is a Tuesday
  expect(dec.slice(0, 3)).toEqual([null, null, '2026-12-01']);
  expect(dec.at(-1)).toBe('2026-12-31');
  expect(['3017620422003', '12345678', '1234', 'adobo'].map(isBarcode)).toEqual([true, true, false, false]);
});

test('a day is recorded only when it is above its limit', () => {
  expect(overRecord('2026-12-23', 2409.6, 2000.2)).toEqual({ date: '2026-12-23', kcal: 2410, limit: 2000, over: 410 });
  expect(overRecord('2026-12-23', 2000, 2000)).toBeNull();
  expect(overRecord('2026-12-23', 0, 2000)).toBeNull();
});

test('every built-in food has a unique name and calories that match its nutrients', () => {
  expect(BUNDLED.length).toBeGreaterThan(750);
  expect(new Set(BUNDLED.map((f) => f.name.toLowerCase())).size).toBe(BUNDLED.length);
});

test('password strength', () => {
  const level = (p, email) => strength(p, email).level;
  expect(['', 'aB3$x'].map((p) => level(p))).toEqual([0, 0]);
  expect(['123456', 'password123', 'aaaaaaaaaaaa', 'qwerty2026', 'mango7'].map((p) => level(p))).toEqual([1, 1, 1, 1, 1]);
  expect(level('mangotreet')).toBe(2);
  expect(['river lamp cactus', 'gT7#kqP2!vXz'].map((p) => level(p))).toEqual([3, 3]);
  expect(level('juandelacruz7', 'juandelacruz@example.com')).toBe(1);
});

test('reads label numbers as printed and leaves gaps empty', () => {
  const label = (l) => parseLabel({ candidates: [{ content: { parts: [{ text: JSON.stringify({ label: l }) }] } }] });
  expect(label({ name: ' Juice ', serving_g: 15, basis_g: 15, kcal: 27, protein: null, carbs: '4.4', fat: 1.7, fiber: null, sugar: 0.3 }))
    .toEqual({ name: 'Juice', serving: 15, basis: 15, kcal: 27, protein: null, carbs: 4.4, fat: 1.7, fiber: null, sugar: 0.3 });
  expect(label({ basis_g: 0, kcal: null, kj: 418.4 })).toMatchObject({ name: '', basis: null, serving: null, kcal: 100 });
  expect(label({ basis_g: '30 g', kcal: '1,200 kcal', carbs: '4,4 g', fat: '0,125', fiber: '3%', sugar: '350 mg', protein: '<1 g' }))
    .toMatchObject({ basis: 30, kcal: 1200, carbs: 4.4, fat: 0.13, fiber: null, sugar: null, protein: null });
  expect(label(null)).toBeNull();
  expect(label({ name: 'Front of a box', kcal: null })).toBeNull();
  expect(() => label(undefined)).toThrow(/unreadable/);
  expect(() => label('none')).toThrow(/unreadable/);
});

test('spoons are offered only for foods measured that way', () => {
  const food = (name) => findByName(BUNDLED, name);
  const spoon = (name, kcal) => tablespoon({ name, kcal });
  expect(['Coffee creamer, powder', 'Coffee creamer, liquid', 'Sugar, white', 'Honey', 'Olive oil', 'Peanut butter', 'Condensed milk, sweetened', 'Yogurt, plain whole', 'Rolled oats, dry'].map((n) => tablespoon(food(n))))
    .toEqual([6, 15, 12.6, 21, 13.6, 16, 19, 15, 5]);
  for (const name of ['Pancakes with syrup', 'Tuna, canned in oil', 'Butter chicken', 'Chicken parmesan', 'Coffee jelly (Filipino)', 'Atis (sugar apple)', 'Potato, boiled', 'Ice cream, vanilla', 'White rice, cooked', 'Milk, whole'])
    expect(tablespoon(food(name)), name).toBeNull();
  // Names from Open Food Facts: the calories tell a creamer powder from a liquid one, and a condiment from a dish.
  expect([spoon('Creamer (Nestle)', 540), spoon('Coffee-mate Original', 530), spoon('French Vanilla Creamer', 230), spoon('Peanut Butter Crunchy 340g', 600), spoon('Sugar, brown', 380)]).toEqual([6, 6, 15, 16, 13.5]);
  for (const [name, kcal] of [['Coca-Cola Zero Sugar', 0], ['Milk tea brown sugar', 80], ['Tuna mayo', 220], ['Tuna vegetable oil', 200], ['Biscuits & gravy', 100], ['Popcorn butter', 500], ['Popcorn salt', 480], ['Grass jelly', 40], ['Overnight oats', 120], ['Coffee w/ creamer', 40]])
    expect(spoon(name, kcal), name).toBeNull();
});
test('powders offer spoons, but not the foods and drinks made from them', () => {
  const spoon = (name, kcal, more) => tablespoon({ name, kcal, ...more });
  // Many online records of a coffee jar have no calories, or those of a cup.
  for (const kcal of [undefined, 4, 380]) expect(spoon('Nescafé Gold', kcal)).toBe(3);
  for (const [name, kcal, grams] of [['Milo Twin (Nestlé)', 391, 7], ['Bear Brand Fortified Powdered Milk Drink (Nestlé)', 463, 7.5], ['3 In 1 Coffee Mix (UCC)', 450, 9], ['Honey Lemon (Tang)', 400, 12], ['Whey Blend Vanilla Icecream (Elite Labs USA)', 390, 6.5], ['Collagen Peptides (Pure Form)', 380, 5], ['Original Powdered Peanut Butter (PB2)', 461, 6.5], ['Beef Soup Stock (Dasida)', 250, 8], ['Magic Sarap', 0, 12], ['Garlic powder', 331, 9.5]])
    expect(spoon(name, kcal), name).toBe(grams);
  for (const [name, kcal] of [['Nescafe Gold Latte', 60], ['Milo Cereal (Nestlé)', 376], ['Milo', 60], ['Ice Cream (Brazilian Coffee)', 249], ['Matcha latte', 60], ['Protein bar', 380], ['Protein pancake', 330], ['Whey Protein Oats (Quaker)', 391], ['Malted Cocoa Waffle (Ovaltine)', 468], ['Trail Mix', 540], ['Black pepper beef', 200], ['64% Dark Chocolate Coins 100% Cacao Butter (Auro)', 560]])
    expect(spoon(name, kcal), name).toBeNull();
  expect(spoon('Nescafe Classic', 1, { unit: 'ml' })).toBeNull();
  expect(startAmount({ name: 'Nescafe Gold', kcal: 380, source: 'openfoodfacts' })).toEqual({ grams: 3, unit: 'tbsp' });
  expect(startAmount({ name: '3 In 1 Coffee Mix (UCC)', kcal: 450, serving: 20, source: 'packaged' })).toEqual({ grams: 20, unit: 'g' });
});
test('only spoon foods start at a spoon', () => {
  const start = (name) => startAmount(findByName(BUNDLED, name));
  expect(start('Coffee creamer, powder')).toEqual({ grams: 6, unit: 'tbsp' });
  expect(start('Honey')).toEqual({ grams: 21, unit: 'tbsp' });
  for (const name of ['Greek yogurt, plain nonfat', 'Raisins', 'Mango graham']) expect(start(name)).toEqual({ grams: 100, unit: 'g' });
  expect(startAmount(searchLocal(BUNDLED, 'shepu')[0])).toEqual({ grams: 15, unit: 'g' });
  for (const q of ['letchon sauce', 'mang tomas', 'sarsa']) expect(startAmount(searchLocal(BUNDLED, q)[0]), q).toEqual({ grams: 15, unit: 'tbsp' });
  expect(searchLocal([{ name: 'Letchon ni nanay' }], 'letchon')).toHaveLength(1);
  expect(startAmount({ name: 'Sardines tomato sauce', kcal: 160, source: 'openfoodfacts' }).grams).toBe(100);
  expect(startAmount({ name: 'Creamer', kcal: 540, source: 'openfoodfacts' })).toEqual({ grams: 6, unit: 'tbsp' });
});
test('a day that shows 0 left is full, and only a whole calorie more is over', () => {
  expect(share(2189.6, 2190)).toBe(1);
  expect(share(2190.4, 2190)).toBe(1);
  expect(share(2189.4, 2190)).toBeLessThan(1);
  expect(share(2190.6, 2190)).toBeGreaterThan(1);
});
test('liquids are measured in ml or oz, everything else in grams', () => {
  const units = (name) => Object.keys(measure(findByName(BUNDLED, name)).per).join(' ');
  for (const name of ['Coca-Cola', 'Diet cola (Coke Zero, zero sugar)', 'Milk, whole', 'Milk tea with pearls', 'Coffee, black', 'Red wine', 'Rum / whisky / vodka', "Sago't gulaman", 'Buko juice with coconut strips, sweetened']) expect(units(name), name).toBe('ml oz');
  for (const name of ['Olive oil', 'Soy sauce', 'Vinegar', 'Honey', 'Coconut milk', 'Coffee creamer, liquid']) expect(units(name), name).toBe('ml oz tsp tbsp');
  for (const name of ['Coffee creamer, powder', 'Sugar, white', 'Peanut butter']) expect(units(name), name).toBe('g tsp tbsp');
  for (const name of ['White rice, cooked', 'Sinigang na baboy', 'Coffee jelly (Filipino)', 'Tuna, canned in water', 'Avocado with milk and sugar', 'Ice candy, buko', 'Orange', 'Taho', 'Watermelon']) expect(units(name), name).toBe('g');
  // Open Food Facts names: a powder has far more calories than the drink, and some foods only end like one.
  const base = (name, kcal) => measure({ name, kcal }).base;
  for (const [name, kcal] of [['Coca-Cola Zero 330ml', 0], ['Pepsi Max (Pepsi)', 0], ['Orange Juice (Del Monte)', 45], ['Royal Tru-Orange', 48]]) expect(base(name, kcal), name).toBe('ml');
  for (const [name, kcal] of [['Orange juice drink', 380], ['3in1 coffee', 450], ['Baking soda', 0], ['Tuna in water', 116], ['Cookies in milk', 120], ['Dairy Milk', 534], ['Tartar sauce', 400]]) expect(base(name, kcal), name).toBe('g');
});
test('liquid amounts are stored in grams and shown in ml', () => {
  expect(startAmount(findByName(BUNDLED, 'Coca-Cola'))).toEqual({ grams: 250, unit: 'ml' });
  expect(startAmount(findByName(BUNDLED, 'Rum / whisky / vodka'))).toEqual({ grams: 45, unit: 'ml' });
  expect(startAmount(findByName(BUNDLED, 'Olive oil'))).toEqual({ grams: 13.6, unit: 'tbsp' });
  const cola = { foodName: 'Coca-Cola', grams: 354.88, kcal: 149 };
  expect([amount(cola), amount({ ...cola, unit: 'g' }), amount({ ...cola, unit: 'oz' })]).toEqual(['355 ml', '355 ml', '12 oz (355 ml)']);
  expect(amount({ foodName: 'Olive oil', grams: 13.6, kcal: 120, unit: 'tbsp' })).toBe('1 tbsp (15 ml)');
  expect(amount({ foodName: 'White rice, cooked', grams: 150, kcal: 195, unit: 'tbsp' })).toBe('150 g');
  expect(Math.round(per100(findByName(BUNDLED, 'Olive oil')).kcal)).toBe(801);
  expect(per100(findByName(BUNDLED, 'Milk, whole'))).toMatchObject({ unit: '100 ml', kcal: 61 });
});
test('Philippine products are complete, plausible and not in the food list already', () => {
  const list = unpack(rows), names = new Set(BUNDLED.map((f) => f.name.toLowerCase()));
  expect(list.length).toBeGreaterThan(3900);
  expect(new Set(list.map((p) => p.name.toLowerCase())).size).toBe(list.length);
  const wrong = list.filter((p) => !p.name || p.name.length > 300 || names.has(p.name.toLowerCase()) || !/^\d+$/.test(p.code)
    || ![p.kcal, p.protein, p.carbs, p.fat, p.fiber, p.sugar].every((v) => Number.isFinite(v) && v >= 0) || p.kcal > 905 || p.protein + p.carbs + p.fat > 106);
  expect(wrong).toEqual([]);
});
test('products are found by words in any order and by barcode', () => {
  const list = unpack(rows), find = (q, listed) => searchProducts(list, q, listed).map((p) => p.name);
  expect(find('lucky me canton')[0]).toMatch(/lucky me.*canton|canton.*lucky me/i);
  expect(find('CANTON lucky').length).toBeGreaterThan(0);
  expect(searchProducts(list, '4800016052057')[0].name).toMatch(/C2 Lemon/);
  expect(searchProducts(list, '04800016052057')).toHaveLength(1);
  expect(find('x')).toEqual([]);
  expect(searchProducts(null, 'coke')).toEqual([]);
  const [first] = find('piattos');
  expect(find('piattos', [{ name: first }])).not.toContain(first);
});
test('packaged liquids are measured in ml, also after logging', () => {
  const c2 = { name: 'C2 Lemon (URC)', kcal: 17.5, serving: 200, liquid: true };
  expect(measure(c2).base).toBe('ml');
  expect(startAmount(c2)).toEqual({ grams: 200, unit: 'ml' });
  expect(amount({ foodName: c2.name, grams: 200, kcal: 35, unit: 'ml' })).toBe('200 ml');
});

const OFF = 'https://images.openfoodfacts.org/images/products';
test('pack photos: addresses and their short form', () => {
  const all = [['8936190133155/en.12', '893/619/013/3155/front_en.12'], ['48025515/en.34', '000/004/802/5515/front_en.34'], ['28006570000322/en.3', '280/065/700/00322/front_en.3']];
  for (const [short, path] of all) {
    expect(packUrl(short)).toBe(`${OFF}/${path}.400.jpg`);
    expect(packUrl(packPhoto(`${OFF}/${path}.200.jpg`))).toBe(`${OFF}/${path}.400.jpg`);
  }
  for (const url of [undefined, '', 'http://images.openfoodfacts.org/images/products/893/619/013/3155/front_en.12.200.jpg', 'https://evil.example/images/products/893/619/013/3155/front_en.12.200.jpg', `${OFF}/invalid/front_en.12.200.jpg`])
    expect(packPhoto(url)).toBeNull();
});
test('a stored photo value only ever gives an address of ours or of Open Food Facts', () => {
  expect(readPhoto('chicken-adobo')).toEqual({ src: '/foods/chicken-adobo.webp', similar: false });
  expect(readPhoto('~chicken-adobo').similar).toBe(true);
  expect(readPhoto('~8936190133155/en.12')).toEqual({ src: `${OFF}/893/619/013/3155/front_en.12.400.jpg`, similar: true });
  for (const bad of [null, 7, {}, '', '~', '~~a', '../x', 'a/b', 'A', 'a.b', 'https://evil.example/a.jpg', 'javascript:alert(1)', '893/en.12', '8936190133155/en.12/..', '8936190133155/en.12\n', 'a'.repeat(200)])
    expect(readPhoto(bad)).toBeNull();
});
test('photos by name are only for built-in foods and entries, and similar ones say so', () => {
  const had = new Map(PHOTOS);
  PHOTOS.set('Test rice', 'test-rice').set('Test soup', '~test-stew');
  expect(foodPhoto({ name: 'Test rice', source: 'bundled' })).toEqual({ src: '/foods/test-rice.webp', note: '' });
  expect(foodPhoto({ foodName: 'Test soup' }).note).toBe('Similar food');
  expect(foodPhoto({ foodName: 'Test soup', photo: '~8936190133155/en.12' }).note).toBe('Not this package');
  for (const source of ['custom', 'openfoodfacts', 'packaged']) expect(foodPhoto({ name: 'Test rice', source })).toBeNull();
  expect(foodPhoto({ foodName: 'Unknown' })).toBeNull();
  PHOTOS.clear();
  had.forEach((v, k) => PHOTOS.set(k, v));
});
test('products and online results carry their pack photo', () => {
  const [a, b, c] = unpack([['A', 1, 0, 0, 0, 0, 0, 0, 0, '8936190133155', 'en.12'], ['B', 1, 0, 0, 0, 0, 0, 0, 0, '48025515', ''], ['C', 1, 0, 0, 0, 0, 0, 0, 0, '48025516', '']], { 48025515: '~off:8936190133155/en.12' });
  expect([a.photo, b.photo, c.photo]).toEqual(['8936190133155/en.12', '~8936190133155/en.12', undefined]);
  const list = unpack(rows).filter((p) => p.photo);
  expect(list.length).toBeGreaterThan(2000);
  expect(list.filter((p) => !foodPhoto(p)?.src.startsWith(OFF))).toEqual([]);
  const online = (url) => parseProducts([{ product_name: 'X', nutriments: { 'energy-kcal_100g': 1 }, image_front_small_url: url }])[0];
  expect(online(`${OFF}/893/619/013/3155/front_en.12.200.jpg`).photo).toBe('8936190133155/en.12');
  expect(online('https://evil.example/x.jpg')).not.toHaveProperty('photo');
});

test('logged and online pack photos are swapped for the checked ones', async () => {
  const photos = data['product-photos.json'], [code] = Object.entries(photos).find(([, p]) => p.startsWith('p-'));
  expect(await checkedPhoto(`${code}/en.1`)).toBe(photos[code]);
  expect(await checkedPhoto(`~${code.padStart(14, '0')}/en.1`)).toBe(`~${photos[code]}`); // still not this package
  for (const p of ['99999999/en.1', 'chicken-adobo', '~chicken-adobo']) expect(await checkedPhoto(p)).toBe(p);
});

test('coffee powders and the other products added by hand', () => {
  const list = unpack(rows), get = (n) => list.find((p) => p.name === n);
  for (const n of ['Nescafé Gold', 'Nescafé Classic']) {
    expect(get(n).kcal).toBe(353);
    expect(tablespoon(get(n))).toBe(3); // 1 tsp is 1 g, about 4 kcal
  }
  expect(Math.round(get('San Miguel Pale Pilsen').kcal * 3.3)).toBe(140);
  for (const n of ['White Rabbit Creamy Candy', 'Beng-Beng', 'Curly Tops (Ricoa)']) expect(get(n)).toBeTruthy();
});

const data = Object.fromEntries(Object.entries(import.meta.glob('../../src/data/food-photos/*.json', { eager: true, import: 'default' })).map(([k, v]) => [k.split('/').pop(), v]));
/** Every value is well formed, and every file it names exists and has a credit. */
const faults = (values) => values.filter((v) => {
  const p = readPhoto(v), file = p?.src.startsWith('/foods/'), c = file && (data['credits.json']?.[v.replace('~', '')] ?? data['product-credits.json']?.[v.replace('~', '')]);
  return !p || (file && !(c?.by && c.license && /^https?:\/\//.test(c.licenseUrl) && /^https?:\/\//.test(c.source) && existsSync(`public${p.src}`)));
});
test.runIf(data['photos.json'] && data['credits.json'])('every built-in food has a photo with a credit', () => {
  const names = new Set(BUNDLED.map((f) => f.name));
  expect([...PHOTOS.keys()].filter((n) => !names.has(n))).toEqual([]);
  expect([...names].filter((n) => !PHOTOS.has(n))).toEqual([]);
  expect(faults([...PHOTOS.values()])).toEqual([]);
});
test.runIf(data['product-photos.json'] && data['product-credits.json'])('every product has a photo, and the borrowed ones have a credit', () => {
  const photos = data['product-photos.json'], codes = new Set(rows.map((r) => r[9]));
  expect(Object.keys(photos).filter((c) => !codes.has(c))).toEqual([]);
  const list = unpack(rows, photos);
  expect(list.filter((p) => !p.photo).map((p) => p.name)).toEqual([]);
  expect(faults(list.map((p) => p.photo))).toEqual([]);
});
