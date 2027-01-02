import { test, expect } from 'vitest';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  initializeFirestore, connectFirestoreEmulator, disableNetwork, doc, getDocFromCache,
  writeBatch, deleteField, terminate,
} from 'firebase/firestore';
import { createSaves, saveStatus } from '../../src/lib/saves.js';
import { dayGoal, overRecord } from '../../src/lib/extras.js';

test('Firestore offline cache keeps one entry, its goal and the pending state through edit and delete', async () => {
  const app = initializeApp({ projectId: 'demo-calorie-tracker' }, 'offline-test');
  const db = initializeFirestore(app, {});
  connectFirestoreEmulator(db, '127.0.0.1', 8085);
  try {
    await disableNetwork(db);
    const saves = createSaves();
    const date = '2027-01-02';
    const day = doc(db, 'users/test/days/' + date);
    const over = doc(db, 'users/test/exceeded/' + date);
    const goal = dayGoal(date, date, 2000);
    for (const kcal of [2010, 1990, 0]) {
      const entry = kcal ? { kcal } : deleteField();
      const record = overRecord(date, kcal, goal.limit);
      saves.confirmed(() => {
        const batch = writeBatch(db);
        batch.set(day, { date, entries: { lunch: entry }, ...goal }, { merge: true });
        if (record) batch.set(over, record);
        else batch.delete(over);
        return batch.commit();
      }, 'Meal', 'entries/' + date, { lunch: entry });
      const cached = await getDocFromCache(day);
      expect(cached.metadata.hasPendingWrites).toBe(true);
      expect(cached.data().entries).toEqual(kcal ? { lunch: { kcal } } : {});
      expect(cached.data().limit).toBe(2000);
      expect((await getDocFromCache(over)).exists()).toBe(!!record);
      expect(saveStatus(saves.read(), false)).toBe('Offline - waiting to sync');
      expect(saves.read().failed).toHaveLength(0);
    }
  } finally {
    await terminate(db);
    await deleteApp(app);
  }
});
