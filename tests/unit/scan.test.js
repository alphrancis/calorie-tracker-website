import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { POST } from '../../api/scan.js';

const PHOTO = '/9j/4AAQSkZJRg==';
const send = (body, token = 'good') =>
  POST(new Request('http://x/api/scan', { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: typeof body === 'string' ? body : JSON.stringify(body) }));
let gemini, calls, lookup, person = 0;

beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', 'secret-key');
  vi.stubEnv('VITE_FIREBASE_API_KEY', 'web-key');
  vi.stubEnv('VITE_USE_EMULATORS', '');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  calls = [];
  const localId = `person${++person}`;
  lookup = () => Response.json({ users: [{ localId }] });
  gemini = () => Response.json({ candidates: [{ content: { parts: [{ text: '{"foods":[{"name":"Rice","grams":150,"kcal_per_100g":130}]}' }] } }] });
  vi.stubGlobal('fetch', async (url, o) => {
    if (url.includes('accounts:lookup')) return JSON.parse(o.body).idToken === 'good' ? lookup() : Response.json({ error: { message: 'INVALID_ID_TOKEN' } }, { status: 400 });
    calls.push(o);
    return gemini();
  });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

test('scans for a signed-in person, with the key only in the request to Gemini', async () => {
  const res = await send({ image: PHOTO, grams: null });
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ foods: [{ name: 'Rice', grams: 150, kcal: 130 }] });
  expect(calls[0].headers['x-goog-api-key']).toBe('secret-key');
});
test('refuses visitors and bad tokens before calling Gemini', async () => {
  expect((await send({ image: PHOTO }, '')).status).toBe(401);
  expect((await send({ image: PHOTO }, 'expired')).status).toBe(401);
  expect(calls).toHaveLength(0);
});
test('refuses anything that is not a photo or a sensible weight', async () => {
  for (const body of ['not json', 'null', {}, { image: 'aGVsbG8=' }, { image: '/9j/' + 'A'.repeat(3_000_001) }, { image: PHOTO, grams: '5 g' }, { image: PHOTO, grams: -1 }])
    expect((await send(body)).status).toBe(400);
  expect(calls).toHaveLength(0);
});
test('keeps Gemini error details out of the answer, and passes on the limit', async () => {
  gemini = () => Response.json({ error: { message: 'API key secret-key is blocked' } }, { status: 403 });
  const res = await send({ image: PHOTO });
  expect(res.status).toBe(502);
  expect(await res.text()).not.toMatch(/key/);
  gemini = () => Response.json({}, { status: 429 });
  expect((await send({ image: PHOTO })).status).toBe(429);
});
test('says so when the key is not set', async () => {
  vi.stubEnv('GEMINI_API_KEY', '');
  expect((await send({ image: PHOTO })).status).toBe(503);
});
test('a site setup problem is not reported as an expired sign-in', async () => {
  for (const status of [400, 403, 429]) {
    lookup = () => Response.json({ error: { message: 'API key not valid. Please pass a valid API key.' } }, { status });
    expect((await send({ image: PHOTO })).status).toBe(502);
  }
  expect(calls).toHaveLength(0);
});
test('limits one account without holding up others', async () => {
  for (let i = 0; i < 10; i++) expect((await send({ image: PHOTO })).status).toBe(200);
  expect((await send({ image: PHOTO })).status).toBe(429);
  expect(calls).toHaveLength(10);
  lookup = () => Response.json({ users: [{ localId: 'someone else' }] });
  expect((await send({ image: PHOTO })).status).toBe(200);
});
test('does not blame the visitor when the server cannot reach Gemini', async () => {
  gemini = () => { throw new TypeError('fetch failed'); };
  const res = await send({ image: PHOTO });
  expect(res.status).toBe(502);
  expect(await res.text()).not.toMatch(/connection/);
});
test('a tiny typed weight still counts as weighed', async () => {
  await send({ image: PHOTO, grams: 0.4 });
  expect(calls[0].body).toMatch(/weighed on a scale: 1 g/);
});
test('passes a hint to Gemini and refuses one that is too long', async () => {
  expect((await send({ image: PHOTO, hint: 'kilawin, "shirataki" rice' })).status).toBe(200);
  expect(JSON.parse(calls[0].body).contents[0].parts[0].text).toContain('describes it as: "kilawin, \\"shirataki\\" rice"');
  await send({ image: PHOTO, hint: '  ' });
  expect(calls[1].body).not.toContain('describes it as');
  for (const hint of ['x'.repeat(201), 5, {}]) expect((await send({ image: PHOTO, hint })).status).toBe(400);
});
test('reads a nutrition label when asked to', async () => {
  gemini = () => Response.json({ candidates: [{ content: { parts: [{ text: '{"label":{"basis_g":15,"kcal":27}}' }] } }] });
  expect(await (await send({ image: PHOTO, label: true })).json()).toMatchObject({ label: { basis: 15, kcal: 27, fat: null } });
  expect(calls[0].body).toContain('nutrition facts printed');
  gemini = () => Response.json({ candidates: [{ content: { parts: [{ text: '{"label":null}' }] } }] });
  const none = await send({ image: PHOTO, label: true });
  expect([none.status, await none.json()]).toEqual([200, { label: null }]);
});
