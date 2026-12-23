import { useSyncExternalStore } from 'react';

const subs = new Set();
const notify = () => subs.forEach((f) => f());
window.addEventListener('popstate', notify);
window.addEventListener('hashchange', notify);

export function useRoute() {
  const hash = useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => window.location.hash);
  const [path, query] = hash.slice(1).split('?');
  return { path: path || '/', params: new URLSearchParams(query) };
}
export function go(path) {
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
