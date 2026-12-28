import { packUrl } from './pack.js';

const files = import.meta.glob('../data/food-photos/photos.json', { eager: true, import: 'default' });
/** Name of a built-in food → its photo: a file in public/foods, with "~" in front when it shows a similar food. */
export const PHOTOS = new Map(Object.entries(Object.values(files)[0] ?? {}));
const FILE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Reads "chicken-adobo" or "8936190133155/en.12", each with or without "~". null for anything else, so no other address can get in. */
export function readPhoto(photo) {
  if (typeof photo !== 'string' || photo.length > 120) return null;
  const similar = photo.startsWith('~'), id = photo.slice(similar ? 1 : 0), src = packUrl(id) ?? (FILE.test(id) ? `/foods/${id}.webp` : null);
  return src && { src, similar };
}

/** The picture for a food or a logged entry as { src, note }, or null when there is none. note is set when it shows something similar. */
export function foodPhoto({ name, foodName, source, photo }) {
  const own = readPhoto(photo);
  // An online product or a person's own food can share a name with a built-in one and still be something else.
  const p = own ?? (!source || source === 'bundled' ? readPhoto(PHOTOS.get(name ?? foodName)) : null);
  return p && { src: p.src, note: !p.similar ? '' : own ? 'Not this package' : 'Similar food' };
}
