import { useSyncExternalStore } from 'react';

const subs = new Set();
const root = document.documentElement;
const current = () => root.dataset.theme; // set in index.html before the first paint
const system = matchMedia('(prefers-color-scheme: dark)');

function apply(theme) {
  root.dataset.theme = theme;
  document.querySelector('meta[name=theme-color]').content = theme === 'dark' ? '#080c10' : '#f1f6f9';
  subs.forEach((f) => f());
}
// Follow the device until the person picks a mode.
system.addEventListener('change', (e) => { if (!localStorage.getItem('theme')) apply(e.matches ? 'dark' : 'light'); });

export const useTheme = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), current);

/** Switches mode; the new one spreads from the button behind an orange and blue ring (see styles.css). */
export function toggleTheme(e) {
  const next = current() === 'dark' ? 'light' : 'dark';
  localStorage.setItem('theme', next);
  const r = e.currentTarget.getBoundingClientRect();
  root.style.setProperty('--x', `${r.left + r.width / 2}px`);
  root.style.setProperty('--y', `${r.top + r.height / 2}px`);
  if (!document.startViewTransition) return apply(next);
  document.startViewTransition(() => apply(next));
}
