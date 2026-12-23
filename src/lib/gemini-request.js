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

const LABEL_PROMPT = `This photo should show the nutrition facts printed on a food package. Copy the numbers exactly as printed.
Do not calculate, convert to another serving, estimate, or fill in anything from memory. Use null for anything that is not printed or not readable.
- All numbers must come from one column. "basis_g" is the weight in grams that this column is for. Count 1 ml as 1 g.
- If there is a per-100 g or per-100 ml column, alone or next to others, copy that one and set "basis_g" to 100, whatever the serving size is.
- Otherwise copy the per-serving column and set "basis_g" to the weight of one serving. If no weight is printed for the serving,
  use null. Never use the net weight of the whole package, unless the label says the package is one serving.
- If there are values for the food as sold (dry, powder, "as packaged") and as prepared (cooked, with milk, with water), copy only
  the as-sold values. If only as-prepared values are printed, "basis_g" is the prepared weight, or null if that is not printed.
- "serving_g" is the weight of one serving in grams, or null.
- "kcal" is energy in kcal (Calories), not kJ and not calories from fat. Use null if only kJ is printed, and put that number in "kj".
- The nutrients are in grams, not milligrams and not % daily value. For "less than 1 g" use 0.5.
- "name" is the brand and product name if they are readable in the photo, else null.
Respond with JSON only, matching this schema:
{"label":{"name":string|null,"serving_g":number|null,"basis_g":number|null,"kcal":number|null,"kj":number|null,"protein":number|null,"carbs":number|null,"fat":number|null,"fiber":number|null,"sugar":number|null}}
If there are no printed nutrition facts in the photo, return {"label":null}.`;

/** Reads the nutrition facts in a photo of a package. Resolves to null when there are none. */
export const askLabel = async (key, image) => parseLabel(await ask(key, image, LABEL_PROMPT));

/** Sends one JPEG (base64) to Gemini and returns the foods in it. */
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
  return parseResponse(await ask(key, image, text));
}

/** Errors carry a message that is fit to show. */
async function ask(key, image, text) {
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
  return body;
}

function readJson(body) {
  const text = body?.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? '').join('');
  if (!text) throw new Error('The AI gave no answer for this photo. Scan again or try another photo.');
  try {
    return JSON.parse(text.replace(/^```(json)?|```$/gm, '').trim());
  } catch {
    throw new Error(UNREADABLE);
  }
}
const UNREADABLE = 'The AI sent back an unreadable answer. Please scan again.';

/** The numbers as printed, for `basis` grams of the food. null means the label doesn't say. */
export function parseLabel(body) {
  const data = readJson(body);
  const l = data?.label;
  if (l === null) return null;
  if (typeof l !== 'object') throw new Error(UNREADABLE);
  // Text must be a plain number, with at most a unit we expect: "3%" and "350 mg" are not grams.
  const n = (v) => {
    let x = v;
    if (typeof v === 'string') {
      const t = v.trim().match(/^(\d+(?:[.,]\d+)*)\s*(?:g|ml|kcal|kj|cal|calories)?$/i)?.[1];
      // "1,200" is a thousand and more; "4,4" and "0,125" have a decimal comma.
      x = t && Number(/^[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(t) ? t.replaceAll(',', '') : t.replace(',', '.'));
    }
    return typeof x === 'number' && x >= 0 && x < 100000 ? Math.round(x * 100) / 100 : null;
  };
  const out = {
    name: typeof l.name === 'string' ? l.name.trim().slice(0, 100) : '',
    basis: n(l.basis_g) || null,
    serving: n(l.serving_g) || null,
    kcal: n(l.kcal) ?? (n(l.kj) === null ? null : Math.round(n(l.kj) / 4.184)),
    protein: n(l.protein), carbs: n(l.carbs), fat: n(l.fat), fiber: n(l.fiber), sugar: n(l.sugar),
  };
  return [out.kcal, out.protein, out.carbs, out.fat].every((v) => v === null) ? null : out;
}

export function parseResponse(body) {
  const data = readJson(body);
  const foods = Array.isArray(data) ? data : data?.foods;
  if (!Array.isArray(foods)) throw new Error(UNREADABLE);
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
