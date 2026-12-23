/** Draws an image or video frame at a limited size and returns a JPEG data URL. */
export function toJpeg(src, w, h, max, quality) {
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', quality);
}
function load(url) {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => fail(new Error('That file could not be opened as a photo. Try a JPG or PNG.'));
    img.src = url;
  });
}
export async function fileToJpeg(file, max = 1024) {
  const url = URL.createObjectURL(file);
  try {
    const img = await load(url);
    return toJpeg(img, img.naturalWidth, img.naturalHeight, max, 0.8);
  } finally {
    URL.revokeObjectURL(url);
  }
}
/** Small copy that is stored in the database next to the logged food. */
export async function thumbnail(dataUrl) {
  const img = await load(dataUrl);
  return toJpeg(img, img.naturalWidth, img.naturalHeight, 240, 0.72);
}
