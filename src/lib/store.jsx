import { signOut } from 'firebase/auth';
import {
  connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  clearIndexedDbPersistence, collection, deleteDoc, deleteField, doc, getDoc, getDocFromCache, getDocsFromServer, increment, onSnapshot,
  query, runTransaction, setDoc, terminate, waitForPendingWrites, where, writeBatch,
} from 'firebase/firestore';
import { createSaves, saveStatus } from './saves.js';
import { useSyncExternalStore, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { dailyLimit, forGrams, macroTargets, sumMacros } from './calc.js';
import { dayGoal, overRecord, wasWithin } from './extras.js';
import { addDays, computeStreak, dayKey, weekOf } from './dates.js';
import { auth } from './firebase.js';
import { BUNDLED, findByName } from './foods.js';

/*
 * Firestore layout (all private to the signed-in user, see firestore.rules):
 *   users/{uid}               name + body profile
 *   users/{uid}/days/{date}   { date, limit, estimatedLimit, entries: { [id]: entry }, water: ml }
 *   users/{uid}/weights/{date} { date, kg }
 *   users/{uid}/exceeded/{date} { date, kcal, limit, over } days above the limit, kept in step with the day
 *   users/{uid}/meals/{id}    { name, items: [entry without id] } saved meals
 *   users/{uid}/foods/{id}    custom foods and remembered online foods
 *   users/{uid}/photos/{id}   { data } small meal thumbnail
 * Totals are always derived from the entries, so they cannot drift apart.
 */
// Loaded only for a signed-in user. Keep the shared offline cache across tabs.
const db = initializeFirestore(auth.app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
if (import.meta.env.VITE_USE_EMULATORS) connectFirestoreEmulator(db, '127.0.0.1', 8085);

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

/** Entries of one day document, oldest first. */
const readDay = (d) =>
  Object.entries(d.data()?.entries ?? {})
    .map(([id, e]) => ({ ...e, id, date: d.id }))
    .sort((a, b) => a.at - b.at);
const readGoals = s => Object.fromEntries(s.docs.map(d => [d.id, {
  limit: d.get('limit'), estimatedLimit: d.get('estimatedLimit'),
}]));
const readDays = (s) => Object.fromEntries(s.docs.map((d) => [d.id, readDay(d)]));

/**
 * After signing out, don't leave this person's records behind on a shared computer.
 * Every open tab runs this. Each closes its database before clearing, so the last one always succeeds.
 */
export async function leave() {
  await terminate(db);
  await Promise.race([clearIndexedDbPersistence(db).catch(() => {}), new Promise((ok) => setTimeout(ok, 3000))]);
  window.location.replace(window.location.pathname);
}

const newId = () => doc(collection(db, '_')).id;

/** Today's key; updates when the tab is left open past midnight. */
function useToday() {
  const [today, setToday] = useState(() => dayKey(new Date()));
  useEffect(() => {
    const check = () => setToday(dayKey(new Date()));
    const t = setInterval(check, 30000);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => (clearInterval(t), window.removeEventListener('focus', check), document.removeEventListener('visibilitychange', check));
  }, []);
  return today;
}

export function StoreProvider({ user, children }) {
  const [profile, setProfile] = useState(undefined); // undefined = loading, null = new user
  const [goals, setGoals] = useState({});
  const [days, setDays] = useState({});
  const [water, setWaterMap] = useState({});
  const [weights, setWeights] = useState([]);
  const [exceeded, setExceeded] = useState({});
  const [meals, setMeals] = useState([]);
  // Newest records, for writes that come before the next render or outlive one (Undo).
  // seen: oldest day loaded so far. sure: the same, once the server has confirmed it.
  const live = useRef({ days: {}, goals: {}, water: {}, exceeded: {} });
  const unsure = useRef(new Set()); // days changed before all their records had arrived
  const asking = useRef(new Set());
  const [myFoods, setMyFoods] = useState([]);
  const [picked, setPicked] = useState(null); // null = follow today
  const [reach, setReach] = useState(null); // oldest day a calendar has asked for
  const [toast, setToast] = useState(null);
  const [online, setOnline] = useState(navigator.onLine);
  const today = useToday();
  const selected = picked ?? today;
  const uid = user?.uid;

  const showToast = useCallback((text, action) => setToast({ text, action, id: Math.random() }), []);
  const readFailed = useCallback(
    (e) => {
      console.error(e);
      if (auth.currentUser) showToast('Could not load your records. Please reload the page.');
    },
    [showToast],
  );
  const saves = useMemo(() => createSaves(), [uid]);
  const { confirmed: save } = saves;
  const sync = useSyncExternalStore(saves.subscribe, saves.read);
  const status = saveStatus(sync, online);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  /** Adds the over-limit record for a day to a batch, or removes it when the day is back within the limit. */
  const mark = useCallback((batch, id, date, list, had = live.current.exceeded[date], day = live.current.goals[date]) => {
    const { limit: now, today } = live.current;
    const goal = dayGoal(date, today, now, day, had);
    if ((list.length || had || day?.limit) && (day?.limit !== goal.limit || !!day?.estimatedLimit !== goal.estimatedLimit))
      batch.set(doc(db, 'users', id, 'days', date), { date, ...goal }, { merge: true });
    const next = overRecord(date, sumMacros(list).kcal, goal.limit);
    const ref = doc(db, 'users', id, 'exceeded', date);
    if (next) batch.set(ref, next);
    else if (had) batch.delete(ref);
  }, []);
  /**
   * Checks days again that were changed before all their records had arrived. Reads the
   * day in a transaction, straight from the server: right after a save, the local copy can hold only the new entry.
   */
  const settle = useCallback(
    (id) => {
      if (!live.current.sureOver || !live.current.sure) return;
      for (const date of unsure.current) {
        if (asking.current.has(date)) continue;
        asking.current.add(date);
        waitForPendingWrites(db)
          .then(() => runTransaction(db, async (tx) => {
            const day = await tx.get(doc(db, 'users', id, 'days', date));
            const had = await tx.get(doc(db, 'users', id, 'exceeded', date));
            mark(tx, id, date, readDay(day), had.data(), day.data() ?? {});
          }))
          .then(() => unsure.current.delete(date), (e) => console.warn('Will check this day again:', e.message))
          .finally(() => asking.current.delete(date));
      }
    },
    [mark],
  );
  /**
   * Two devices can change the same day at the same time, and each only knows its own part.
   * So once everything is saved and loaded, compare the over-limit records with the real totals.
   * Older days without a record are left alone: the limit they had is unknown.
   */
  const recheck = useCallback(
    (id) => {
      const l = live.current;
      if (l.ready && l.cleanDays && l.cleanOver) {
        const total = (date) => sumMacros(l.days[date] ?? []).kcal;
        for (const [date, r] of Object.entries(l.exceeded)) if (date >= l.sure && Math.round(total(date)) !== r.kcal) unsure.current.add(date);
        for (const [date, list] of Object.entries(l.days)) {
          if (!list.length || (date !== l.today && !l.goals[date]?.limit)) continue;
          const goal = dayGoal(date, l.today, l.limit, l.goals[date], l.exceeded[date]);
          const expected = overRecord(date, total(date), goal.limit);
          if (l.goals[date]?.limit !== goal.limit || expected?.limit !== l.exceeded[date]?.limit) unsure.current.add(date);
        }
      }
      settle(id);
    },
    [settle],
  );


  useEffect(() => {
    setProfile(undefined);
    setDays({});
    setGoals({});
    setWaterMap({});
    setWeights([]);
    setMeals([]);
    setExceeded({});
    setMyFoods([]);
    setPicked(null);
    setReach(null);
    live.current = { ...live.current, days: {}, goals: {}, water: {}, exceeded: {}, seen: null, sure: null, seenOver: false, sureOver: false, cleanDays: false, cleanOver: false };
    unsure.current.clear();
    if (!uid) return;
    save(() => waitForPendingWrites(db), 'Sync check', 'startup'); // changes from an earlier visit may still be waiting
    const stopProfile = onSnapshot(
      doc(db, 'users', uid),
      { includeMetadataChanges: true },
      (s) => {
        if (s.exists()) {
          // Keep setup mounted until the server accepts the first plan.
          setProfile(previous => s.metadata.hasPendingWrites && previous === null ? null : s.data());
        }
        // "Missing" from the offline cache alone doesn't mean this is a new user.
        else if (!s.metadata.fromCache) setProfile(null);
      },
      readFailed,
    );
    const stopFoods = onSnapshot(
      collection(db, 'users', uid, 'foods'),
      (s) => setMyFoods(s.docs.map((d) => ({ ...d.data(), id: d.id }))),
      readFailed,
    );
    const stopWeights = onSnapshot(
      collection(db, 'users', uid, 'weights'),
      (s) => setWeights(s.docs.map((d) => d.data()).sort((a, b) => a.date.localeCompare(b.date))),
      readFailed,
    );
    const stopMeals = onSnapshot(
      collection(db, 'users', uid, 'meals'),
      (s) => setMeals(s.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => a.name.localeCompare(b.name))),
      readFailed,
    );
    const stopExceeded = onSnapshot(
      collection(db, 'users', uid, 'exceeded'),
      { includeMetadataChanges: true },
      (s) => {
        const l = live.current;
        setExceeded((l.exceeded = Object.fromEntries(s.docs.map((d) => [d.id, d.data()]))));
        l.seenOver = true;
        if (!s.metadata.fromCache) l.sureOver = true;
        l.cleanOver = !s.metadata.fromCache && !s.metadata.hasPendingWrites;
        recheck(uid);
      },
      readFailed,
    );
    return () => (stopProfile(), stopFoods(), stopWeights(), stopMeals(), stopExceeded());
  }, [uid, readFailed, recheck, save]);

  // About 13 months of days covers the week strip, insights and streak; reach
  // further back only when an older day is opened.
  const base = addDays(today, -400);
  const weekStart = weekOf(selected)[0];
  const from = [weekStart, base, reach ?? base].sort()[0];
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      query(collection(db, 'users', uid, 'days'), where('date', '>=', from)),
      { includeMetadataChanges: true },
      (s) => {
        const l = live.current;
        setWaterMap((l.water = Object.fromEntries(s.docs.map((d) => [d.id, d.data().water ?? 0]))));
        setGoals((l.goals = readGoals(s)));
        setDays((l.days = readDays(s)));
        l.seen = from;
        if (!s.metadata.fromCache) l.sure = from;
        l.cleanDays = !s.metadata.fromCache && !s.metadata.hasPendingWrites;
        recheck(uid);
      },
      readFailed,
    );
  }, [uid, from, readFailed, recheck]);

  const totals = useMemo(
    () => Object.fromEntries(Object.entries(days).filter(([, e]) => e.length).map(([d, e]) => [d, sumMacros(e).kcal])),
    [days],
  );
  const streak = useMemo(() => computeStreak(new Set(Object.keys(totals)), today), [totals, today]);
  // A remembered online food has no room for a photo, but the entries logged from it have one.
  const allFoods = useMemo(() => {
    const photos = new Map(Object.values(days).flat().filter((e) => e.photo).map((e) => [e.foodName, e.photo]));
    return [...BUNDLED, ...myFoods.map((f) => (f.source === 'openfoodfacts' && photos.has(f.name) ? { ...f, photo: photos.get(f.name) } : f))];
  }, [myFoods, days]);
  const entries = days[selected] ?? [];
  const limit = profile?.sex ? dailyLimit(profile) : 2000;
  const goalFor = date => dayGoal(date, today, limit, goals[date], exceeded[date]);
  Object.assign(live.current, { limit, today, ready: Boolean(profile?.sex) });

  const actions = useMemo(() => {
    if (!uid) return {};
    const at = (...p) => doc(db, 'users', uid, ...p);
    /** Marks a day at once when all its records are here; otherwise settle() does it once they are. */
    const check = (batch, date, had, snapshot) => {
      const l = live.current, list = l.days[date] ?? [];
      if (!l.sureOver || !l.sure || date < l.sure) unsure.current.add(date);
      // Today can't lose its recorded limit, so mark it from what is here even when offline.
      if (!unsure.current.has(date) || (date === l.today && l.seen && l.seenOver)) mark(batch, uid, date, list, had, snapshot);
    };
    /** Every food change goes through here, so the day and its over-limit record are saved together. null removes an entry.
     * had: the over-limit record from before a delete, for Undo; null when there was none. */
    const write = (date, patch, prepare, previous) => {
      if (!Object.keys(patch).length) return Promise.resolve(false);
      return save(changes => {
        const had = previous === undefined ? live.current.exceeded[date] : previous;
        const batch = writeBatch(db);
        prepare?.(batch, changes);
        const l = live.current, old = l.days[date] ?? [];
        const list = old.filter((e) => !(e.id in changes));
        for (const [id, e] of Object.entries(changes)) if (e) list.push({ ...e, id, date });
        live.current.days = { ...live.current.days, [date]: list };
        const entries = Object.fromEntries(Object.entries(changes).map(([id, e]) => [id, e ?? deleteField()]));
        // Capture today's goal even before fresh snapshots arrive or if the tab closes offline.
        // For a backdated write, wait for reliable history before filling a missing goal.
        const known = l.sureOver && l.sure && date >= l.sure;
        const within = known && wasWithin({ past: date !== l.today, day: l.goals[date], over: had, before: sumMacros(old).kcal, after: sumMacros(list).kcal });
        const snapshot = !within && (date === l.today || known)
          ? dayGoal(date, l.today, l.limit, l.goals[date], had)
          : undefined;
        batch.set(at('days', date), { date, entries, ...snapshot }, { merge: true });
        if (!within) check(batch, date, had ?? undefined, snapshot);
        const result = batch.commit();
        if (unsure.current.has(date)) settle(uid);
        return result;
      }, 'Food log for ' + date, 'entries/' + date, patch);
    };
    const getPhoto = async (id) => (await getDoc(at('photos', id))).data()?.data;
    const remove = (date, ids) => write(date, Object.fromEntries(ids.map((id) => [id, null])));
    return {
      /** Log earlier entries again, exactly as they were. */
      repeat(list, meal, date) {
        const now = Date.now();
        const added = Object.fromEntries(list.map(({ id, date: _, ...e }, i) => [newId(), { ...e, meal: meal ?? e.meal, at: now + i }]));
        write(date, added);
        showToast(list.length === 1 ? `Logged ${list[0].foodName}` : `Logged ${list.length} items`, { label: 'Undo', run: () => remove(date, Object.keys(added)) });
      },
      updateEntry: ({ id, date, ...e }) => write(date, { [id]: e }),
      /** The limit changed, so check today again. */
      recheckToday() {
        save(() => {
          const batch = writeBatch(db);
          check(batch, live.current.today);
          return batch.commit();
        }, 'Daily limit', 'limit');
      },
      saveMeal(name, list) {
        if (list.length > 50) return showToast('A saved meal can hold up to 50 foods.');
        const items = list.map(({ foodName, grams, unit, photo, kcal, protein, carbs, fat }) => ({ foodName, grams, ...(unit && { unit }), ...(photo && { photo }), kcal, protein, carbs, fat, photoId: null }));
        const id = newId();
        save(() => setDoc(at('meals', id), { name, items }), name, 'meal/' + id);
        showToast(`Saved ${name}`);
      },
      deleteMeal({ id, ...m }) {
        save(() => deleteDoc(at('meals', id)), m.name, 'meal/' + id);
        showToast(`Removed ${m.name}`, { label: 'Undo', run: () => save(() => setDoc(at('meals', id), m), m.name, 'meal/' + id) });
      },
      setFast: (fast) => save(() => setDoc(at(), { fast }, { merge: true }), 'Fasting timer', 'fast'),
      /** Adds to the stored amount, so quick taps all count. */
      addWater(date, ml) {
        const { water: w } = live.current, had = w[date] ?? 0;
        const add = Math.min(20000 - had, Math.max(-had, ml));
        if (!add) return;
        live.current.water = { ...w, [date]: had + add };
        save(() => setDoc(at('days', date), { date, water: increment(add) }, { merge: true }), 'Water for ' + date);
      },
      saveWeight(date, kg) {
        save(() => setDoc(at('weights', date), { date, kg }), 'Weight for ' + date, 'weight/' + date);
        showToast(`Weight saved: ${kg} kg`, { label: 'Use it in my plan', run: () => save(fields => setDoc(at(), fields, { merge: true }), 'Plan weight', 'profile', { weightKg: kg }) });
      },
      deleteWeight: date => save(() => deleteDoc(at('weights', date)), 'Weight for ' + date, 'weight/' + date),
      saveProfile: p => saves.save(fields => setDoc(at(), fields, { merge: true }), 'Plan', 'profile', p),
      rename: name => save(fields => setDoc(at(), fields, { merge: true }), 'Username', 'profile', { name }),

      /** items: [{ food, grams, unit? }], where unit (g, ml, oz, tsp or tbsp) is how it was measured. Everything is saved together or not at all.
       * photo is the pack photo in the short form of pack.js, photoId a picture the person took. */
      logFoods(items, meal, date, thumb) {
        const photoId = thumb ? newId() : null;
        const now = Date.now();
        const added = {};
        items.forEach(({ food, grams, unit }, i) => {
          added[newId()] = { meal, foodName: food.name, grams, ...forGrams(food, grams), ...(unit && { unit }), ...(food.photo && { photo: food.photo }), photoId, at: now + i };
        });
        return write(date, added, batch => thumb && batch.set(at('photos', photoId), { data: thumb }));
      },
      async deleteEntry({ id, date, ...e }) {
        const had = live.current.exceeded[date] ?? null;
        // Kept for Undo. A photo that was on screen is already on this device; a slow connection must not hold up the delete.
        const photo = e.photoId && (await Promise.race([
          getDocFromCache(at('photos', e.photoId)).then((s) => s.data()?.data).catch(() => getPhoto(e.photoId)).catch(() => null),
          new Promise((ok) => setTimeout(ok, 1500)),
        ]));
        // The photo goes in the same save, unless another entry still shows it.
        const inUse = () => Object.values(live.current.days).some((list) => list.some((x) => x.id !== id && x.photoId === e.photoId));
        write(date, { [id]: null }, (batch) => e.photoId && !inUse() && batch.delete(at('photos', e.photoId)));
        showToast(`Removed ${e.foodName}`, {
          label: 'Undo',
          run: () => write(date, { [id]: e.photoId && !photo && !inUse() ? { ...e, photoId: null } : e }, (batch) => photo && batch.set(at('photos', e.photoId), { data: photo }), had),
        });
      },
      /** Without the photo: the rules have no field for it. */
      addFood({ photo, ...food }) {
        const id = newId();
        return save(() => setDoc(at('foods', id), food), food.name, 'food/' + id);
      },
      deleteFood: id => save(() => deleteDoc(at('foods', id)), 'Custom food', 'food/' + id),
      getPhoto,
      /** Every day ever logged, for the export. Fails when offline. */
      async allDays() {
        const [days, records] = await Promise.all(['days', 'exceeded'].map(path =>
          getDocsFromServer(collection(db, 'users', uid, path))));
        return { days: readDays(days), goals: readGoals(days), records: readGoals(records) };
      },

      async signOut() {
        const synced = await Promise.race([
          waitForPendingWrites(db).then(() => true, () => false),
          new Promise((ok) => setTimeout(() => ok(false), 4000)),
        ]);
        if ((!synced || saves.read().pending || saves.read().failed.length) && !confirm("Some records haven't been saved online yet and will be lost. Sign out anyway?")) return;
        await signOut(auth); // leave() follows, in this and every other open tab
      },
    };
  }, [uid, save, saves, mark, settle, showToast]);

  const hasProfile = Boolean(profile?.sex);
  const lastLimit = useRef(null);
  useEffect(() => {
    if (!uid || !hasProfile) return void (lastLimit.current = null);
    if (lastLimit.current === null || lastLimit.current.date !== today) recheck(uid); // the records may have arrived before the plan
    if (lastLimit.current?.date === today && lastLimit.current.limit !== limit) actions.recheckToday();
    lastLimit.current = { date: today, limit };
  }, [uid, hasProfile, limit, today]);
  const value = {
    user, profile, today, selected, days, weights, meals, water: water[selected] ?? 0, entries, totals, streak, myFoods, allFoods, toast, status, online, failed: sync.failed, showToast,
    selectDay: (d) => setPicked(d === today ? null : d),
    loadFrom: (d) => { if (d < from) setReach(d); },
    clearToast: () => setToast(null),
    findFood: (name) => findByName(allFoods, name),
    limit, exceeded, goalFor,
    targets: hasProfile ? macroTargets(profile, goalFor(selected).limit) : null,
    ...actions,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Loads a stored meal thumbnail. */
export function usePhoto(id) {
  const { getPhoto } = useStore();
  const [src, setSrc] = useState(null);
  const current = useRef(id);
  useEffect(() => {
    current.current = id;
    setSrc(null);
    if (id) getPhoto(id).then((d) => current.current === id && setSrc(d ?? null), () => {});
  }, [id, getPhoto]);
  return src;
}
