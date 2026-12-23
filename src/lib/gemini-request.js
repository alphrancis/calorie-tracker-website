// Port of lib/services/photo_analyzer.dart. Used by the server function (api/scan.js), and in the
// browser when someone scans with their own key.
const MODEL = 'gemini-3.5-flash-lite';

const PROMPT = `You are a nutrition assistant. Identify every distinct food or drink in this photo.
For each, estimate the portion weight in grams as served, and the nutrition PER 100 GRAMS.
Recognise Filipino and Asian dishes by their common names (e.g. "Chicken adobo", "Sinigang na baboy").
Respond with JSON only, matching this schema:
{"foods":[{"name":string,"grams":number,"kcal_per_100g":number,"protein_per_100g":number,"carbs_per_100g":number,"fat_per_100g":number}]}
If there is no food, return {"foods":[]}.`;

/** Sends one JPEG (base64) to Gemini and returns the foods in it. Errors carry a message that is fit to show. */
export async function askGemini(key, image, totalGrams) {
  const g = totalGrams && Math.max(1, Math.round(totalGrams));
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
        contents: [{ parts: [{ text }, { inline_data: { mime_type: 'image/jpeg', data: image } }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
      }),
      signal: AbortSignal.timeout(45000),
    });
    raw = await res.text();
  } catch (e) {
    if (e.name === 'TimeoutError') throw new Error('The scan took too long. Please try again.');
    throw Object.assign(new Error('Could not reach Gemini. Check your connection.'), { unreachable: true });
  }
  let body = null;
  try { body = JSON.parse(raw); } catch { /* handled below */ }
  if (res.status === 429) throw Object.assign(new Error('Photo scanning has reached its limit for now. Wait a minute and scan again.'), { status: 429 });
  if (!res.ok) throw Object.assign(new Error(`Gemini error: ${body?.error?.message ?? `HTTP ${res.status}`}`), { refused: true });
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
