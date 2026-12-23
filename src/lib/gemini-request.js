// Port of lib/services/photo_analyzer.dart. Used by the server function (api/scan.js), and in the
// browser when someone scans with their own key.
const MODEL = 'gemini-3.5-flash-lite';

const PROMPT = `You are a nutrition assistant. Identify every distinct food or drink in this photo.
For each, estimate the portion weight in grams as served, and the nutrition PER 100 GRAMS.
Recognise Filipino and Asian dishes by their common names (e.g. "Chicken adobo", "Sinigang na baboy").
Look closely before naming dishes that resemble each other:
- Dinuguan is meat in a thick, opaque, dark brown to black blood gravy. Kilawin or kinilaw is meat or fish in vinegar with
  little or thin, clear liquid, usually with visible raw onion, ginger or chili. Dark meat without a thick gravy is not dinuguan.
- Plain white grains are white rice, which is far more common than shirataki (konjac) rice. A photo alone is not enough to name
  shirataki. If the grains look glassy and translucent, name white rice and put shirataki rice in "could_be".
If the photo leaves real doubt about what a food is, put 1 to 3 other likely foods in "could_be", most likely first, each with its
own nutrition. If you are sure, use an empty list. Never put another wording of the same food there.
Respond with JSON only, matching this schema:
{"foods":[{"name":string,"grams":number,"kcal_per_100g":number,"protein_per_100g":number,"carbs_per_100g":number,"fat_per_100g":number,"could_be":[{"name":string,"kcal_per_100g":number,"protein_per_100g":number,"carbs_per_100g":number,"fat_per_100g":number}]}]}
If there is no food, return {"foods":[]}.`;

/** Sends one JPEG (base64) to Gemini and returns the foods in it. Errors carry a message that is fit to show. */
export async function askGemini(key, image, totalGrams, hint) {
  const g = totalGrams && Math.max(1, Math.round(totalGrams));
  const weighed = g
    ? `${PROMPT}\nThe food in this photo was weighed on a scale: ${g} g in total, not counting the plate or container. ` +
      `Split that weight across the items so their "grams" add up to exactly ${g}.`
    : `${PROMPT}\nNobody weighed this food. Judge each item's weight from its size next to the plate, bowl, cutlery or hands, ` +
      'its depth, and how dense that food is. Give your best single number for each.';
  const text = hint
    ? `${weighed}\nThe person eating this describes it as: ${JSON.stringify(hint)}. Use that only to name the foods. They know what they ` +
      'are eating, so prefer it over how the food looks, unless the photo clearly shows something else. Still list foods they left out.'
    : weighed;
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
  const objects = (list) => (Array.isArray(list) ? list.filter((f) => f && typeof f === 'object') : []);
  const food = (f) => ({
    name: String(f.name ?? '').trim().slice(0, 300),
    kcal: n(f.kcal_per_100g),
    protein: n(f.protein_per_100g),
    carbs: n(f.carbs_per_100g),
    fat: n(f.fat_per_100g),
  });
  // A choice without calories must not pass for 0 kcal. null leaves it to the caller, whose food list may know the food.
  const choice = (f) => ({ ...food(f), kcal: parseFloat(f.kcal_per_100g) >= 0 ? n(f.kcal_per_100g) : null });
  return objects(foods)
    .map((f) => ({ ...food(f), grams: n(f.grams), couldBe: objects(f.could_be).map(choice).filter((o) => o.name).slice(0, 3) }))
    .filter((f) => f.name && f.grams > 0);
}
