import { useSyncExternalStore } from 'react';
import { phone } from './theme.js';

const subs = new Set();
const notify = () => subs.forEach((f) => f());
window.addEventListener('popstate', notify);
window.addEventListener('hashchange', notify);

export function useRoute() {
  const hash = useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => window.location.hash);
  const [path, query] = hash.slice(1).split('?');
  return { path: path || '/', params: new URLSearchParams(query) };
}
const page = (path) => path.split('?')[0];
const ADDING = ['/foods', '/scan', '/custom-food']; // on phones these are tabs of one page, so one Back leaves them all
export function go(path) {
  const from = location.hash.slice(1) || '/';
  if (path === from) return window.scrollTo(0, 0);
  if (phone.matches && (page(path) === page(from) || [path, from].every((p) => ADDING.includes(page(p))))) return replace(path);
  history.pushState({ inApp: true }, '', `#${path}`);
  window.scrollTo(0, 0);
  notify();
}
/** Back to the previous screen, or Home when this page was opened directly. */
export function back() {
  if (history.state?.inApp) return history.back();
  replace('/');
}
export function replace(path) {
  history.replaceState(history.state, '', `#${path}`);
  notify();
}
