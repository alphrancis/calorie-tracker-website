const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function fromKey(k) {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(key, n) {
  const d = fromKey(key);
  return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}
/** Sunday..Saturday of the week containing the day. */
export function weekOf(key) {
  const start = addDays(key, -fromKey(key).getDay());
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}
/** Consecutive logged days ending today (or yesterday if today is empty). */
export function computeStreak(logged, today) {
  let d = logged.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (logged.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}
export const fmt = (key, opts) => fromKey(key).toLocaleDateString('en-US', opts);
