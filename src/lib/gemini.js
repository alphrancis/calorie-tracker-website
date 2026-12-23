// Port of lib/services/photo_analyzer.dart. The site's own key comes from
// VITE_GEMINI_KEY in .env.local (not in git). It is part of the built site, so visitors can read it.
// A person's own key, if they add one, stays in their browser and is used instead.
const MODEL = 'gemini-3.5-flash-lite';
const slot = (uid) => `gemini_api_key:${uid}`;
export const SITE_KEY = import.meta.env.VITE_GEMINI_KEY ?? '';
export const ownKey = (uid) => localStorage.getItem(slot(uid)) ?? '';
export const getKey = (uid) => ownKey(uid) || SITE_KEY;
export const setKey = (uid, key) =>
  key.trim() ? localStorage.setItem(slot(uid), key.trim()) : localStorage.removeItem(slot(uid));

const PROMPT = `You are a nutrition assistant. Identify every distinct food or drink in this photo.
For each, estimate the portion weight in grams as served, and the nutrition PER 100 GRAMS.
Recognise Filipino and Asian dishes by their common names (e.g. "Chicken adobo", "Sinigang na baboy").
Respond with JSON only, matching this schema:
{"foods":[{"name":string,"grams":number,"kcal_per_100g":number,"protein_per_100g":number,"carbs_per_100g":number,"fat_per_100g":number}]}
If there is no food, return {"foods":[]}.`;

export async function analyzePhoto(uid, dataUrl, totalGrams) {
  const key = getKey(uid);
  if (!key) throw new Error('Add your free Gemini API key in Settings first.');
  const g = totalGrams && Math.round(totalGrams);
  const text = g
    ? `${PROMPT}\nThe food in this photo was weighed on a scale: ${g} g in total, not counting the plate or container. ` +
      `Split that weight across the items so their "grams" add up to exactly ${g}.`
    : `${PROMPT}\nNobody weighed this food. Judge each item's weight from its size next to the plate, bowl, cutlery or hands, ` +
      'its depth, and how dense that food is. Give your best single number for each.';
  let res, raw;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text }, { inline_data: { mime_type: 'image/jpeg', data: dataUrl.split(',')[1] } }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
      }),
      signal: AbortSignal.timeout(45000),
    });
    raw = await res.text();
  } catch (e) {
    throw new Error(
      e.name === 'TimeoutError' ? 'The scan took too long. Please try again.' : 'Could not reach Gemini. Check your connection.',
    );
  }
  let body = null;
  try { body = JSON.parse(raw); } catch { /* handled below */ }
  if (res.status === 429) throw new Error('The Gemini key has reached its free limit for now. Wait a minute and scan again.');
  if (!res.ok) throw new Error(`Gemini error: ${body?.error?.message ?? `HTTP ${res.status}`}`);
  return parseResponse(body);
}

export function parseResponse(body) {
  const text = body?.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? '').join('');
  if (!text) throw new Error('The AI gave no answer for this photo. Scan again or try another photo.');
  let foods;
  try {
    const data = JSON.parse(text.replace(/^```(json)?|```$/gm, '').trim());
    foods = Array.isArray(data) ? data : data.foods;
    if (!Array.isArray(foods)) throw new Error('not a list');
  } catch {
    throw new Error('The AI sent back an unreadable answer. Please scan again.');
  }
  const n = (v) => Math.max(0, Number(v) || 0);
  return foods
    .filter((f) => f && typeof f === 'object')
    .map((f) => ({
      name: String(f.name ?? '').trim().slice(0, 300),
      grams: n(f.grams),
      kcal: n(f.kcal_per_100g),
      protein: n(f.protein_per_100g),
      carbs: n(f.carbs_per_100g),
      fat: n(f.fat_per_100g),
    }))
    .filter((f) => f.name && f.grams > 0);
}
