// Pure helpers for features the website has on top of the mobile app.
export const WATER_GOAL = 2000; // ml
export const GLASS = 250; // ml

/** Distinct foods from the newest days, latest first, with the grams used last time. */
export function recentFoods(days, count = 6) {
  const seen = new Map();
  for (const d of Object.keys(days).sort().reverse()) {
    for (const e of [...days[d]].reverse()) {
      const k = e.foodName.toLowerCase();
      if (!seen.has(k)) seen.set(k, e);
      if (seen.size === count) return [...seen.values()];
    }
  }
  return [...seen.values()];
}

/** Quotes a value and stops spreadsheets from running it as a formula. */
const cell = (v) => {
  const s = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return `"${s.replaceAll('"', '""')}"`;
};
export function toCsv(days, goalFor) {
  const rows = [['Date', 'Meal', 'Food', 'Grams', 'Calories', 'Protein (g)', 'Carbs (g)', 'Fat (g)']];
  if (goalFor) rows[0].push('Daily limit (kcal)', 'Limit source');
  for (const d of Object.keys(days).sort()) {
    const goal = goalFor?.(d);
    const extra = goal ? [goal.limit, goal.estimatedLimit ? 'Estimated' : 'Recorded'] : [];
    for (const e of days[d]) rows.push([d, e.meal, e.foodName, ...[e.grams, e.kcal, e.protein, e.carbs, e.fat].map((v) => Math.round(v * 10) / 10), ...extra]);
  }
  return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

/** Foods and portions that fit in the calories left, more protein first. seed picks a different set. */
export function fitsIn(foods, left, seed = 0, count = 3) {
  const ok = foods.filter((f) => f.kcal >= 60 && f.kcal <= 300 && f.protein >= 5 && !/sauce|powder|paste|bagoong|dried|dry|raw|flour|cream/i.test(f.name));
  const list = ok
    .map((food) => ({ food, grams: Math.min(250, Math.floor((left / food.kcal) * 2) * 50) }))
    .filter((x) => x.grams >= 50)
    .sort((a, b) => b.food.protein / b.food.kcal - a.food.protein / a.food.kcal)
    .slice(0, 60);
  // Step through the list with a stride that shares no factor with its length.
  const n = list.length;
  if (!n) return [];
  let step = 7;
  while (gcd(step, n) !== 1) step++;
  return Array.from({ length: Math.min(count, n) }, (_, i) => list[((seed * count + i) * step) % n]);
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/** Same food at a new weight. */
export function resize(e, grams) {
  const k = grams / e.grams;
  return { ...e, grams, kcal: e.kcal * k, protein: e.protein * k, carbs: e.carbs * k, fat: e.fat * k };
}

/** Time since a fast began, and how far along it is. */
export function fastStatus(fast, now) {
  const min = Math.max(0, Math.floor((now - fast.start) / 60000));
  return { text: `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`, part: Math.min(1, min / (fast.hours * 60)), done: min >= fast.hours * 60 };
}

/** Month grid for a calendar: blanks before the 1st, then every day key. */
export function monthDays(year, month) {
  const p = (v) => String(v).padStart(2, '0');
  const first = new Date(year, month, 1).getDay(), n = new Date(year, month + 1, 0).getDate();
  return [...Array(first).fill(null), ...Array.from({ length: n }, (_, i) => `${year}-${p(month + 1)}-${p(i + 1)}`)];
}

/** Plan changes apply today. A past day keeps its snapshot, even after the last meal is removed. */
export function dayGoal(date, today, current, day, over) {
  if (date === today) return { limit: Math.round(current), estimatedLimit: false };
  if (day?.limit > 0) return { limit: day.limit, estimatedLimit: !!day.estimatedLimit };
  if (over?.limit > 0) return { limit: over.limit, estimatedLimit: false };
  return { limit: Math.round(current), estimatedLimit: true };
}

/** A past day without a saved limit or an over-limit record was within the limit it had then. Only eating more can change that, not a new plan or an Undo. */
export const wasWithin = ({ past, day, over, before, after }) => past && !day?.limit && !over && (over === null || after <= before);

/** What is stored for a day above its limit, or null when the day is within it. */
export function overRecord(date, kcal, limit) {
  const k = Math.round(kcal), l = Math.round(limit);
  return k > l ? { date, kcal: k, limit: l, over: k - l } : null;
}
