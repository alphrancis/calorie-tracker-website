import { test, expect } from 'vitest';
import { BUNDLED, searchLocal } from '../../src/lib/foods.js';
import { startAmount } from '../../src/lib/spoons.js';

test('regional dishes have usable gram weights', () => {
  const dishes = BUNDLED.filter(f => f.estimate);
  expect(dishes.filter(f => f.estimate === 'recipe').length).toBeGreaterThanOrEqual(21);
  for (const f of dishes) {
    expect(startAmount(f), f.name).toEqual({ grams: f.serving, unit: 'g' });
    for (const k of ['kcal','protein','carbs','fat','fiber','sugar']) expect(f[k], f.name).toBeGreaterThanOrEqual(0);
  }
  for (const q of ['poqui poqui','sinuglaw','pampanga']) {
    expect(searchLocal(BUNDLED,q).length,q).toBeGreaterThan(0);
  }
});
