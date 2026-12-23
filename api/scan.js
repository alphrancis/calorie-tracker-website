// Vercel function: POST /api/scan { image: base64 JPEG, grams: number | null } -> { foods } or { error }.
// Keeps GEMINI_API_KEY on the server and scans only for people who are signed in.
import { askGemini } from '../src/lib/gemini-request.js';

const MAX_IMAGE = 3_000_000; // base64 characters; the site sends far less
const fail = (status, error) => Response.json({ error }, { status });

/** Asks Firebase who the token belongs to. Resolves to false when it is missing, expired or from another project. */
async function signedIn(request) {
  const idToken = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!idToken) return false;
  const host = process.env.VITE_USE_EMULATORS ? 'http://127.0.0.1:9099/identitytoolkit.googleapis.com' : 'https://identitytoolkit.googleapis.com';
  const res = await fetch(`${host}/v1/accounts:lookup?key=${process.env.VITE_FIREBASE_API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
    signal: AbortSignal.timeout(8000),
  });
  if (res.status >= 500) throw new Error(`Sign-in check failed: HTTP ${res.status}`);
  const user = res.ok && (await res.json()).users?.[0];
  return Boolean(user && !user.disabled);
}

export async function POST(request) {
  const key = process.env.GEMINI_API_KEY;
  if (!key || !process.env.VITE_FIREBASE_API_KEY)
    return fail(503, 'Photo scanning is not set up on this site yet. You can add your own Gemini key in Settings.');
  try {
    if (!(await signedIn(request))) return fail(401, 'Your sign-in has expired. Sign in again to scan.');
  } catch (e) {
    console.error(e);
    return fail(502, 'Could not check your sign-in. Please try again.');
  }

  const { image, grams } = (await request.json().catch(() => null)) ?? {};
  // Every base64 JPEG starts with /9j/.
  if (typeof image !== 'string' || image.length > MAX_IMAGE || !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(image))
    return fail(400, 'That photo could not be read. Try another one.');
  if (grams != null && !(typeof grams === 'number' && grams > 0 && grams <= 10000))
    return fail(400, 'Enter a weight from 1 to 10,000 g.');

  try {
    return Response.json({ foods: await askGemini(key, image, grams) });
  } catch (e) {
    console.error('Scan failed:', e.message);
    // Gemini's own error text can describe the key, so it stays in the server log.
    return fail(e.status ?? 502, e.refused ? 'Photo scanning is not available right now. Please try again later.' : e.message);
  }
}
