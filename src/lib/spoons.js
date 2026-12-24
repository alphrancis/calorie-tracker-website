/**
 * Grams in one level tablespoon (15 ml): [end of the food's name, grams, lowest and highest kcal per 100 g].
 * The kcal range keeps out foods that only end in the same word, such as "Cola zero sugar" or "Tuna mayo".
 */
const TABLESPOON = [
  [/\b(powdered|icing|confectioners'?) sugar$/, 8, 300], [/\bbrown sugar$/, 13.5, 300], [/\bsugar$/, 12.6, 300],
  [/\bhoney$/, 21, 250], [/\bsyrup$/, 20, 180], [/\b(jam|jelly|preserves|marmalade)$/, 20, 180], [/\bcondensed milk$/, 19, 200],
  [/\bnutella$|\b(hazelnut|chocolate|cookie|biscoff) spread$/, 18.5, 400], [/\b(peanut|almond|cashew) butter$/, 16, 450],
  [/\b(butter|margarine)$/, 14.2, 550], [/\boil$/, 13.6, 700], [/\bmayo(nnaise)?$/, 13.8, 300], [/\btahini$/, 15, 450],
  [/\b(ketchup|catsup)$/, 17, 0, 160], [/\b(oyster|fish) sauce$|\bpatis$/, 18, 0, 130],
  [/\b(soy|banana|bbq|barbecue|hot|chili|tomato|worcestershire|hoisin|teriyaki|steak) sauce$|\btoyo$/, 16, 0, 250],
  [/\blechon sauce$|\bsarsa$/, 15, 0, 250], [/\btartar sauce$/, 15], [/\bbagoong( alamang)?$/, 17], [/\b(vinegar|suka|gravy|mustard|salsa)$/, 15, 0, 120], [/\b(dressing|hummus|guacamole)$/, 15],
  [/\bevaporated milk$/, 15.8], [/\bcoconut (milk|cream)$/, 15, 100], [/\bwhipped cream$/, 5, 150],
  [/\b(heavy|whipping|all[- ]purpose|sour|table) cream$|^(nestle )?cream$/, 15, 100, 450], [/\bcream cheese$/, 14.5, 200],
  [/\bparmesan( cheese)?$/, 5, 350], [/\b(chia|flax|sesame) ?seeds?$/, 10], [/\b(sunflower|pumpkin) seeds?$/, 9],
  [/\b(milk powder|powdered milk)$/, 7.5, 300], [/\bmilo( powder)?$/, 7, 300], [/\bcocoa( powder)?$/, 5.4, 180], [/\binstant coffee( powder)?$/, 3, 200],
  [/\b(flour|cornstarch)$/, 8, 300], [/\bsalt$/, 18, 0, 20], [/^(minced )?garlic$/, 8.5],
];
/** Also eaten by the bowl, so these offer spoons but don't start at one. */
const BY_THE_BOWL = [[/^(?!frozen).*\b(yogurt|yoghurt)$/, 15], [/^((rolled|instant|quick|dry) )*oats$/, 5, 300], [/^granola$/, 7.5], [/^raisins$/, 9]];
const CREAMER = /\bcreamers?\b|\bcoffee[- ]?mate\b/;

/** Name parts to match: "sugar" and "sugar, white" for "Sugar, white 500g". null for dishes, such as "Tuna in oil". */
function parse(name) {
  const full = name.toLowerCase();
  let head = full.split(/[,(/]/)[0].trim();
  if (/\bw\//.test(full) || /[&+]|\b(with|in|and|on)\b/.test(head)) return null;
  for (let last; last !== head;) {
    last = head;
    head = head.replace(/\s+(\d+(\.\d+)?\s?(g|kg|ml|l|oz)|original|creamy|crunchy|smooth|classic)$/, '');
  }
  return { full, head };
}
function find(rows, { full, head }, kcal) {
  const kind = head === 'sugar' ? full.match(/\b(powdered|icing|brown)\b/)?.[0] : null;
  if (head === 'coffee' && /\binstant\b/.test(full)) head = 'instant coffee';
  if (kind) head = `${kind} sugar`;
  const row = rows.find(([re]) => re.test(head));
  const [, grams, low = 0, high = Infinity] = row ?? [];
  return row && (kcal === undefined || (kcal > low - 0.01 && kcal < high + 0.01)) ? grams : null;
}

/** Grams in a tablespoon of this food, or null when people don't measure it by the spoon. */
export function tablespoon({ name, kcal }) {
  const p = parse(name);
  if (!p) return null;
  // Creamer powder has about 550 kcal per 100 g, the liquid kind 100 to 250.
  if (CREAMER.test(p.head)) return /\bliquid\b/.test(p.full) || kcal < 320 ? 15 : 6;
  return find([...TABLESPOON, ...BY_THE_BOWL], p, kcal);
}

/** Where a new entry starts: one tablespoon of creamer or honey, 100 g of rice or yogurt. */
export function startAmount(food) {
  if (food.serving) return { grams: food.serving, unit: 'g' };
  const p = parse(food.name);
  // Names from outside the built-in list are less predictable, so only creamers start at a spoon there.
  const spoon = p && (CREAMER.test(p.head) ? tablespoon(food) : food.source === 'bundled' ? find(TABLESPOON, p, food.kcal) : null);
  return spoon ? { grams: spoon, unit: 'tbsp' } : { grams: 100, unit: 'g' };
}

export const UNITS = { g: 'grams', tsp: 'teaspoons', tbsp: 'tablespoons' };
/** Grams in one unit; a tablespoon is three teaspoons. */
export const unitGrams = (unit, tbsp) => (unit === 'g' ? 1 : unit === 'tsp' ? tbsp / 3 : tbsp);
