import { expect, test } from 'vitest';
import { dayGoal, overRecord, toCsv, wasWithin } from '../../src/lib/extras.js';
import { macroTargets, share } from '../../src/lib/calc.js';

const date = '2027-01-01', today = '2027-01-02';

test('plan changes affect today, then freeze at midnight', () => {
  const before = dayGoal(date, date, 2000);
  const changed = dayGoal(date, date, 1800, before);
  expect(changed).toEqual({ limit: 1800, estimatedLimit: false });
  const past = dayGoal(date, today, 1700, changed);
  expect(past).toEqual(changed);
  expect(macroTargets({ weightKg: 70 }, past.limit).kcal).toBe(1800);
  expect(share(1750, past.limit)).toBeLessThan(1);
  expect(share(1750, dayGoal(today, today, 1700).limit)).toBeGreaterThan(1);
});

test('a legacy over-limit record survives editing, deleting the last meal and logging again', () => {
  const legacy = overRecord(date, 2020, 2000);
  const saved = dayGoal(date, today, 1700, undefined, legacy);
  expect(saved).toEqual({ limit: 2000, estimatedLimit: false });
  expect(overRecord(date, 1900, saved.limit)).toBeNull();
  expect(overRecord(date, 0, saved.limit)).toBeNull();
  expect(dayGoal(date, today, 1500, saved, null)).toEqual(saved);
  expect(overRecord(date, 2010, saved.limit).over).toBe(10);
});

test('a backdated estimate stays marked after further plan changes', () => {
  const estimate = dayGoal(date, today, 1700);
  expect(estimate).toEqual({ limit: 1700, estimatedLimit: true });
  expect(dayGoal(date, today, 2000, estimate, overRecord(date, 1900, 1700))).toEqual(estimate);
});

test('exports distinguish estimates from daily snapshots and legacy goals', () => {
  const entry = { meal: 'lunch', foodName: 'Rice', grams: 100, kcal: 130, protein: 2, carbs: 28, fat: 0 };
  const days = { [date]: [entry], [today]: [entry], '2026-12-31': [entry] };
  const csv = toCsv(days, d => dayGoal(d, today, 1700, undefined, d === date ? { limit: 2000 } : null));
  expect(csv.split('\r\n').slice(1).map(row => row.split(',').slice(-2))).toEqual([
    ['"1700"', '"Estimated"'], ['"2000"', '"Recorded"'], ['"1700"', '"Recorded"'],
  ]);
});

test('a past day without a saved limit is only judged again after eating more', () => {
  const old = { past: true, before: 2000, after: 1900 };
  expect(wasWithin(old)).toBe(true);
  expect(wasWithin({ ...old, after: 2100 })).toBe(false);
  expect(wasWithin({ ...old, after: 2100, over: null })).toBe(true); // Undo
  expect(wasWithin({ ...old, day: { limit: 1800 } })).toBe(false);
  expect(wasWithin({ ...old, over: { limit: 1800 } })).toBe(false);
  expect(wasWithin({ ...old, past: false })).toBe(false);
});
