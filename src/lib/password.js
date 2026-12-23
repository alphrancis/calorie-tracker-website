export const MIN = 6; // what Firebase accepts
const LABELS = ['Too short', 'Weak', 'Fair', 'Strong'];
// Guessed first by anyone trying passwords, so each counts as one character.
const COMMON = /pass(word)?|qwerty(uiop)?|asdf(ghjkl)?|zxcv(bnm)?|letmein|welcome|admin|iloveyou|mahal(ko)?|calorie|tracker|abc(def?)?|(0?1)?2?3456?7?8?9?0?|(19|20)\d\d|(?<same>.)\k<same>{2,}/gi;

/** How hard a password is to guess: { level: 0 to 3, label, tip }. */
export function strength(password, email = '') {
  const name = email.split('@')[0].toLowerCase();
  const found = (level, tip = '') => ({ level, label: LABELS[level], tip });
  if (password.length < MIN) return found(0, `Use at least ${MIN} characters.`);
  const hasName = name.length >= 3 && password.toLowerCase().includes(name);
  let p = hasName ? password.toLowerCase().replaceAll(name, '*') : password;
  p = p.replace(COMMON, '*');
  const pool = [[/[a-z]/, 26], [/[A-Z]/, 26], [/\d/, 10], [/[^a-zA-Z\d]/, 30]].reduce((n, [re, size]) => n + (re.test(p) ? size : 0), 0);
  const bits = Math.min(p.length, new Set(p).size * 2) * Math.log2(pool);
  if (bits >= 60) return found(3);
  const tip = hasName ? 'Leave out your email name.' : p.length < password.length ? 'Leave out common words, years and number runs.' : 'Make it longer. A few unrelated words work well.';
  return found(bits >= 42 ? 2 : 1, tip);
}
