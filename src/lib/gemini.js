// Photo scanning. The site's key stays on the server, behind /api/scan.
// A person's own key, if they add one, stays in their browser and is used instead.
import { auth } from './firebase.js';
import { askGemini, askLabel } from './gemini-request.js';

const slot = (uid) => `gemini_api_key:${uid}`;
export const ownKey = (uid) => localStorage.getItem(slot(uid)) ?? '';
export const setKey = (uid, key) =>
  key.trim() ? localStorage.setItem(slot(uid), key.trim()) : localStorage.removeItem(slot(uid));

export async function analyzePhoto(uid, dataUrl, totalGrams, hint) {
  const image = dataUrl.split(',')[1], key = ownKey(uid);
  if (key) return askGemini(key, image, totalGrams, hint);
  return post({ image, grams: totalGrams, hint }, (body) => Array.isArray(body?.foods) && body.foods);
}
/** The nutrition facts on a package, or null when the photo shows none. */
export async function readLabel(uid, dataUrl) {
  const image = dataUrl.split(',')[1], key = ownKey(uid);
  if (key) return askLabel(key, image);
  return (await post({ image, label: true }, (body) => body?.label !== undefined && body)).label;
}

async function post(data, read) {
  let res, body;
  try {
    const token = await auth.currentUser.getIdToken();
    res = await fetch('/api/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(58000),
    });
    body = await res.text();
  } catch (e) {
    throw new Error(e.name === 'TimeoutError' ? 'The scan took too long. Please try again.' : 'Could not reach the scanner. Check your connection.');
  }
  try { body = JSON.parse(body); } catch { body = null; } // a host without the function answers with a web page
  const answer = res.ok && read(body);
  if (answer) return answer;
  throw new Error(body?.error ?? 'Photo scanning is not available on this site right now. You can add your own Gemini key in Settings.');
}
