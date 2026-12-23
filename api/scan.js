// Vercel function: POST /api/scan { image: base64 JPEG, grams: number | null, hint: string } -> { foods } or { error }.
// With label: true it reads the nutrition facts on a package instead -> { label } (null when there are none).
// Keeps GEMINI_API_KEY on the server and scans only for people who are signed in.
import { askGemini, askLabel } from '../src/lib/gemini-request.js';

const MAX_IMAGE = 3_000_000; // base64 characters; the site sends far less
const PER_MINUTE = 10, PER_DAY = 100; // scans for one account
const fail = (status, error) => Response.json({ error }, { status });

// Kept in memory, so each running copy of the function counts for itself and a restart clears it.
// It stops one account from using up the key in a burst; a firm limit needs a shared store.
const scans = new Map();
function tooMany(uid, now = Date.now()) {
  const recent = (scans.get(uid) ?? []).filter((t) => now - t < 86_400_000);
  if (recent.length >= PER_DAY) return 'You have reached today’s scan limit. Try again tomorrow, or add your own Gemini key in Settings.';
  if (recent.filter((t) => now - t < 60_000).length >= PER_MINUTE) return 'That was a lot of scans at once. Wait a minute and scan again.';
  if (scans.size > 5000) scans.clear();
  scans.set(uid, [...recent, now]);
  return null;
}

/** Asks Firebase who the token belongs to. Resolves to null when it is missing, expired or from another project. */
async function signedIn(request) {
  const idToken = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!idToken) return null;
  const host = process.env.VITE_USE_EMULATORS ? 'http://127.0.0.1:9099/identitytoolkit.googleapis.com' : 'https://identitytoolkit.googleapis.com';
  const res = await fetch(`${host}/v1/accounts:lookup?key=${process.env.VITE_FIREBASE_API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
    signal: AbortSignal.timeout(8000),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const reason = body?.error?.message ?? '';
    if (/^(INVALID_ID_TOKEN|TOKEN_EXPIRED|USER_NOT_FOUND|USER_DISABLED)/.test(reason)) return null;
    // Anything else is about the site, such as a wrong or restricted Firebase key.
    throw new Error(`Sign-in check failed: HTTP ${res.status} ${reason}`);
  }
  const user = body?.users?.[0];
  return user && !user.disabled ? user.localId : null;
}

export async function POST(request) {
  const key = process.env.GEMINI_API_KEY;
  if (!key || !process.env.VITE_FIREBASE_API_KEY)
    return fail(503, 'Photo scanning is not set up on this site yet. You can add your own Gemini key in Settings.');
  let uid;
  try {
    uid = await signedIn(request);
    if (!uid) return fail(401, 'Your sign-in has expired. Sign in again to scan.');
  } catch (e) {
    console.error(e.message);
    return fail(502, 'Could not check your sign-in. Please try again.');
  }

  const { image, grams, hint, label } = (await request.json().catch(() => null)) ?? {};
  // Every base64 JPEG starts with /9j/.
  if (typeof image !== 'string' || image.length > MAX_IMAGE || !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(image))
    return fail(400, 'That photo could not be read. Try another one.');
  if (grams != null && !(typeof grams === 'number' && grams > 0 && grams <= 10000))
    return fail(400, 'Enter a weight from 1 to 10,000 g.');
  if (hint != null && !(typeof hint === 'string' && hint.length <= 200)) return fail(400, 'Keep the hint under 200 characters.');

  const wait = tooMany(uid);
  if (wait) return fail(429, wait);

  try {
    if (label === true) return Response.json({ label: await askLabel(key, image) });
    return Response.json({ foods: await askGemini(key, image, grams, hint?.trim()) });
  } catch (e) {
    console.error('Scan failed:', e.message);
    // Gemini's own error text can describe the key, so it stays in the server log.
    return fail(e.status ?? 502, e.refused || e.unreachable ? 'Photo scanning is not available right now. Please try again later.' : e.message);
  }
}
