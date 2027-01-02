import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { disableNetwork, enableNetwork, getDocFromCache, getDocFromServer, deleteField, doc, getDoc, increment, setDoc, setLogLevel } from 'firebase/firestore';
import { createSaves } from '../../src/lib/saves.js';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';

let env, ana, ben, guest;
const profile = { name: 'Ana', age: 25, sex: 'female', heightCm: 160, weightKg: 55, activity: 'light', goal: 'maintain', manualMaintenance: null };
const entry = { meal: 'lunch', foodName: 'Rice', grams: 100, kcal: 130, protein: 2, carbs: 28, fat: 0, photoId: null, at: 1 };
const food = { name: 'Lugaw', kcal: 60, protein: 1, carbs: 12, fat: 1, fiber: 0, sugar: 0, source: 'custom' };

beforeAll(async () => {
  setLogLevel('silent');
  env = await initializeTestEnvironment({ projectId: 'demo-calorie-tracker', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
  ana = env.authenticatedContext('ana').firestore();
  ben = env.authenticatedContext('ben').firestore();
  guest = env.unauthenticatedContext().firestore();
});
beforeEach(() => env.clearFirestore());
afterAll(() => env?.cleanup());

test('a queued meal survives reconnect and retry with one entry', async () => {
  const date = '2026-12-23';
  const ref = doc(ana, 'users/ana/days/' + date);
  const write = () => setDoc(ref, { date, entries: { lunch1: entry } }, { merge: true });
  await disableNetwork(ana);
  const saves = createSaves();
  const queued = saves.save(write, 'Lunch', 'lunch1');
  try {
    expect((await getDocFromCache(ref)).metadata.hasPendingWrites).toBe(true);
  } finally {
    await enableNetwork(ana);
  }
  expect(await queued).toBe(true);
  expect(saves.read()).toEqual({ pending: false, failed: [] });
  // Simulate an ambiguous acknowledgement and replay with the same entry ID.
  await write();
  const saved = await getDocFromServer(ref);
  expect(saved.metadata.hasPendingWrites).toBe(false);
  expect(saved.data().entries).toEqual({ lunch1: entry });
});

test('day limits survive edits and reject invalid or cross-account writes', async () => {
  const date = '2026-12-23';
  const path = 'users/ana/days/' + date;
  const day = doc(ana, path);
  await assertSucceeds(setDoc(day, { date, entries: { lunch: entry } }));
  await assertFails(setDoc(day, { estimatedLimit: true }, { merge: true }));
  await assertSucceeds(setDoc(day, { limit: 2000, estimatedLimit: false }, { merge: true }));
  await assertSucceeds(setDoc(day, { entries: { lunch: deleteField() } }, { merge: true }));
  expect((await getDocFromServer(day)).data().limit).toBe(2000);
  for (const limit of [-1, 0, 0.5, 30001, '2000']) {
    await assertFails(setDoc(day, { limit }, { merge: true }));
  }
  await assertFails(setDoc(day, { estimatedLimit: 1 }, { merge: true }));
  await assertFails(setDoc(doc(ben, path), { date, limit: 1700 }));
});

test('owner can save everything the website writes', async () => {
  await assertSucceeds(setDoc(doc(ana, 'users/ana'), profile, { merge: true }));
  await assertSucceeds(setDoc(doc(ana, 'users/ana'), { name: 'Annie' }, { merge: true }));
  await assertSucceeds(setDoc(doc(ana, 'users/ana'), { fast: { start: 1, hours: 16 } }, { merge: true }));
  await assertSucceeds(setDoc(doc(ana, 'users/ana'), { fast: null }, { merge: true }));
  await assertSucceeds(setDoc(doc(ana, 'users/ana/meals/m'), { name: 'Usual lunch', items: [{ foodName: 'Rice', grams: 100, kcal: 130, protein: 2, carbs: 28, fat: 0, photoId: null }] }));
  const day = doc(ana, 'users/ana/days/2026-12-23');
  await assertSucceeds(setDoc(day, { date: '2026-12-23', entries: { a: entry } }, { merge: true }));
  await assertSucceeds(setDoc(day, { date: '2026-12-23', entries: { a: deleteField() } }, { merge: true }));
  await assertSucceeds(setDoc(day, { date: '2026-12-23', water: 500 }, { merge: true }));
  await assertSucceeds(setDoc(day, { date: '2026-12-23', water: increment(250) }, { merge: true }));
  await assertSucceeds(setDoc(doc(ana, 'users/ana/days/2026-12-24'), { date: '2026-12-24', water: 250 }, { merge: true }));
  await assertSucceeds(setDoc(doc(ana, 'users/ana/weights/2026-12-23'), { date: '2026-12-23', kg: 55.4 }));
  await assertSucceeds(setDoc(doc(ana, 'users/ana/exceeded/2026-12-23'), { date: '2026-12-23', kcal: 2400, limit: 2000, over: 400 }));
  await assertSucceeds(setDoc(doc(ana, 'users/ana/foods/f'), food));
  await assertSucceeds(setDoc(doc(ana, 'users/ana/photos/p'), { data: 'data:image/jpeg;base64,AAAA' }));
});

test('other people and visitors cannot read or write', async () => {
  await setDoc(doc(ana, 'users/ana'), profile);
  for (const db of [ben, guest])
    for (const path of ['users/ana', 'users/ana/days/2026-12-23', 'users/ana/foods/f', 'users/ana/photos/p', 'users/ana/weights/2026-12-23', 'users/ana/meals/m', 'users/ana/exceeded/2026-12-23']) {
      await assertFails(getDoc(doc(db, path)));
      await assertFails(setDoc(doc(db, path), profile));
    }
  await assertFails(setDoc(doc(ben, 'users/ana/days/2026-12-23'), { date: '2026-12-23', entries: {} }));
});

test('bad data is refused', async () => {
  const me = doc(ana, 'users/ana');
  await assertFails(setDoc(me, { ...profile, name: '' }));
  await assertFails(setDoc(me, { ...profile, name: 'x'.repeat(41) }));
  await assertFails(setDoc(me, { ...profile, age: 5 }));
  await assertFails(setDoc(me, { ...profile, admin: true }));
  await assertFails(setDoc(doc(ana, 'users/ana/days/today'), { date: 'today', entries: {} }));
  await assertFails(setDoc(doc(ana, 'users/ana/foods/f'), { ...food, kcal: -1 }));
  await assertFails(setDoc(doc(ana, 'users/ana/photos/p'), { data: 'https://example.com/x.jpg' }));
  await assertFails(setDoc(doc(ana, 'users/ana/days/2026-12-23'), { date: '2026-12-23', water: -1 }));
  await assertFails(setDoc(doc(ana, 'users/ana/weights/2026-12-23'), { date: '2026-12-23', kg: 900 }));
  await assertFails(setDoc(doc(ana, 'users/ana/meals/m'), { name: 'Empty', items: [] }));
  await assertFails(setDoc(me, { ...profile, fast: { start: 1, hours: 90 } }));
  await assertFails(setDoc(doc(ana, 'users/ana/exceeded/2026-12-23'), { date: '2026-12-23', kcal: 1900, limit: 2000, over: -100 }));
  await assertFails(setDoc(doc(ana, 'other/x'), { a: 1 }));
});

test('profiles accept all six buddies and reject unknown customizations', async () => {
  const me = doc(ana, 'users/ana');
  await assertSucceeds(setDoc(me, profile));
  for (const mascot of ['boy', 'girl', 'rice', 'avo', 'kai', 'mika']) {
    for (const mascotColor of ['mint', 'coral', 'ocean', 'violet', 'original']) {
      await assertSucceeds(setDoc(me, { mascot, mascotColor }, { merge: true }));
    }
  }
  await assertFails(setDoc(me, { mascot: 'unknown' }, { merge: true }));
  await assertFails(setDoc(me, { mascotColor: '#123456' }, { merge: true }));
  await assertFails(setDoc(doc(ben, 'users/ana'), { mascot: 'rice' }, { merge: true }));
});
