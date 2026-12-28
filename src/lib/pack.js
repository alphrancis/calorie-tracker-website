// Front-of-pack photos at Open Food Facts, kept as "8936190133155/en.12": barcode, language of the pack, version of the photo.
const PACK = /^(\d{8,14})\/([a-z]{2})\.(\d{1,5})$/;
const FRONT = /^https:\/\/images\.openfoodfacts\.org\/images\/products\/(\d{3})\/(\d{3})\/(\d{3})\/(\d{4,5})\/front_([a-z]{2})\.(\d{1,5})\.\d+\.jpg$/;

/** Address of a pack photo, 400 px, or null for anything that is not exactly in the short form. */
export function packUrl(photo) {
  const m = typeof photo === 'string' && PACK.exec(photo);
  if (!m) return null;
  const folder = m[1].padStart(13, '0').replace(/^(...)(...)(...)/, '$1/$2/$3/');
  return `https://images.openfoodfacts.org/images/products/${folder}/front_${m[2]}.${m[3]}.400.jpg`;
}
/** The short form of an address from Open Food Facts. Any other address gives null. */
export function packPhoto(url) {
  const m = typeof url === 'string' && FRONT.exec(url);
  return m ? `${m[1]}${m[2]}${m[3]}${m[4]}/${m[5]}.${m[6]}` : null;
}
