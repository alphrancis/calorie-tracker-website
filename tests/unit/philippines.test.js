import { test, expect } from 'vitest';
import { BUNDLED, searchLocal } from '../../src/lib/foods.js';
import { startAmount } from '../../src/lib/spoons.js';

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
