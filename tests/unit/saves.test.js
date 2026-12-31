import { afterEach, expect, test, vi } from 'vitest';
import { createSaves, saveStatus } from '../../src/lib/saves.js';

afterEach(() => vi.restoreAllMocks());

test('disconnect while saving leaves one pending write for Firestore to resume', async () => {
  const saves = createSaves();
  const ack = Promise.withResolvers();
  const write = vi.fn(() => ack.promise);
  const result = saves.save(write, 'Lunch');
  expect(saveStatus(saves.read(), true)).toBe('Saving...');
  expect(saveStatus(saves.read(), false)).toBe('Offline - waiting to sync');
  expect(saves.read().failed).toEqual([]);
  expect(saveStatus(saves.read(), true)).toBe('Saving...');
  ack.resolve();
  expect(await result).toBe(true);
  expect(write).toHaveBeenCalledTimes(1);
  expect(saveStatus(saves.read(), true)).toBe('Synced');
});

test('rejected writes stay available and double retry sends one copy', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const saves = createSaves();
  const ack = Promise.withResolvers();
  const entries = {};
  const write = vi.fn(() => ack.promise.then(() => { entries.lunch1 = 'Rice'; }))
    .mockRejectedValueOnce(new Error('denied'));
  expect(await saves.save(write, 'Lunch')).toBe(false);
  await saves.save(async () => {}, 'Weight');
  expect(saveStatus(saves.read(), true)).toBe('Save failed');
  const [job] = saves.read().failed;
  const retry = job.retry();
  job.retry();
  expect(saves.read().pending).toBe(true);
  ack.resolve();
  expect(await retry).toBe(true);
  job.retry();
  expect(entries).toEqual({ lunch1: 'Rice' });
  expect(write).toHaveBeenCalledTimes(2);
  expect(saveStatus(saves.read(), true)).toBe('Synced');
});

test('a rejected plan keeps its draft until a corrected save replaces it', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const saves = createSaves();
  const draft = { sex: 'female', mascot: 'mika', mascotColor: 'violet' };
  const denied = vi.fn(() => { throw new Error('denied'); });
  expect(await saves.save(denied, 'Plan', 'profile', draft)).toBe(false);
  const [failed] = saves.read().failed;
  expect(failed.plan).toBe(true);
  expect(failed.draft).toEqual(draft);
  await saves.save(async () => {}, 'Plan', 'profile', { ...draft, mascot: 'rice' });
  failed.retry();
  expect(denied).toHaveBeenCalledTimes(1);
  expect(saves.read().failed).toHaveLength(0);
});

test('late failure cannot restore an older edit after replacement', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const saves = createSaves();
  const ack = Promise.withResolvers();
  const old = saves.save(() => ack.promise, 'Username', 'name');
  await saves.save(async () => {}, 'Username', 'name');
  expect(saves.read().pending).toBe(true);
  ack.reject(new Error('denied'));
  expect(await old).toBe(false);
  expect(saves.read()).toEqual({ pending: false, failed: [] });
});

test('retrying a meal leaves a later edit and deletion alone', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const saves = createSaves();
  const entries = {};
  const apply = patch => Object.assign(entries, patch);
  const write = vi.fn(apply).mockRejectedValueOnce(new Error('denied'));
  await saves.save(write, 'Meal', 'day/1', { rice: 100, egg: 2, fruit: 1 });
  const [failed] = saves.read().failed;
  await saves.save(apply, 'Edit', 'day/1', { rice: 150 });
  await saves.save(apply, 'Delete', 'day/1', { egg: null });
  await failed.retry();
  expect(entries).toEqual({ rice: 150, egg: null, fruit: 1 });
  expect(write.mock.calls[1][0]).toEqual({ fruit: 1 });
});

test('a successful retry runs the original confirmation once, discard never does', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const saves = createSaves();
  const done = vi.fn();
  const write = vi.fn().mockRejectedValueOnce(new Error('denied'));
  const result = saves.confirmed(write, 'Delete').then(ok => ok && done());
  await Promise.resolve();
  expect(done).not.toHaveBeenCalled();
  const [failed] = saves.read().failed;
  await failed.retry();
  await result;
  failed.retry();
  expect(done).toHaveBeenCalledTimes(1);
  write.mockRejectedValueOnce(new Error('denied'));
  const dismissed = saves.confirmed(write, 'Delete').then(ok => ok && done());
  await Promise.resolve();
  saves.read().failed[0].dismiss();
  await dismissed;
  expect(done).toHaveBeenCalledTimes(1);
});

test('retrying a failed profile respects a subsequent rename and weight change', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const saves = createSaves();
  const profile = {};
  const merge = fields => Object.assign(profile, fields);
  const savePlan = vi.fn(merge).mockRejectedValueOnce(new Error('denied'));
  await saves.save(savePlan, 'Plan', 'profile', { name: 'Ana', weightKg: 60, sex: 'female', mascot: 'avo' });
  await saves.confirmed(merge, 'Username', 'profile', { name: 'Annie' });
  await saves.confirmed(merge, 'Weight', 'profile', { weightKg: 61 });
  const [plan] = saves.read().failed;
  expect(plan.plan).toBe(true);
  await plan.retry();
  expect(profile).toEqual({ name: 'Annie', weightKg: 61, sex: 'female', mascot: 'avo' });
});
