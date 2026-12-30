import { test, expect } from 'vitest';
import { BUNDLED, searchLocal } from '../../src/lib/foods.js';
import { localPacks, searchProducts, loadProducts } from '../../src/lib/products.js';
import { forGrams } from '../../src/lib/calc.js';
import { startAmount } from '../../src/lib/spoons.js';
import labels from '../../src/data/ph-products/label-portions.json';

test('regional dishes and restaurant portions have usable gram weights', () => {
  const dishes = BUNDLED.filter(f => f.estimate);
  expect(dishes.filter(f => f.estimate === 'recipe').length).toBeGreaterThanOrEqual(21);
  expect(dishes.filter(f => f.estimate === 'menu').length).toBeGreaterThanOrEqual(27);
  for (const f of dishes) {
    expect(startAmount(f), f.name).toEqual({ grams: f.serving, unit: 'g' });
    for (const k of ['kcal','protein','carbs','fat','fiber','sugar']) expect(f[k], f.name).toBeGreaterThanOrEqual(0);
  }
  for (const q of ['poqui poqui','sinuglaw','pampanga','Jollibee spaghetti','Mang Inasal paa','chowking chao fan','McDo chicken','KFC zinger']) {
    expect(searchLocal(BUNDLED,q).length,q).toBeGreaterThan(0);
  }
});

test('packaged products preserve their listed portions and work alongside barcode search', async () => {
  const all = await loadProducts();
  expect(localPacks.length).toBeGreaterThanOrEqual(10);
  for (const label of labels) {
    const f = searchProducts(all,label.name)[0];
    expect(f.name).toBe(label.name);
    expect(startAmount(f)).toEqual({ grams: label.serving, unit:'g' });
    for (const [key,value] of Object.entries(forGrams(f,label.serving))) expect(value).toBeCloseTo(label[key],2);
  }
  expect(searchProducts(localPacks,'4801234567890')).toEqual([]);
});
