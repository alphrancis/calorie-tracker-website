/**
 * Grams in one level tablespoon (15 ml): [end of the food's name, grams, lowest and highest kcal per 100 g].
 * The kcal range keeps out foods that only end in the same word, such as "Cola zero sugar" or "Tuna mayo".
 */
const TABLESPOON = [
  [/\b(powdered|icing|confectioners'?) sugar$/, 8, 300], [/\bbrown sugar$/, 13.5, 300], [/\bsugar$/, 12.6, 300],
  [/\bhoney$/, 21, 250], [/\bsyrup$/, 20, 180], [/\b(jam|jelly|preserves|marmalade)$/, 20, 180], [/\bcondensed milk$/, 19, 200],
  [/\bnutella$|\b(hazelnut|chocolate|cookie|biscoff) spread$/, 18.5, 400], [/\b(peanut|almond|cashew) butter$/, 16, 450],
  [/(?<!\bca?cao )\b(butter|margarine)$/, 14.2, 550], [/\boil$/, 13.6, 700], [/\bmayo(nnaise)?$/, 13.8, 300], [/\btahini$/, 15, 450],
  [/\b(ketchup|catsup)$/, 17, 0, 160], [/\b(oyster|fish) sauce$|\bpatis$/, 18, 0, 130],
  [/\b(soy|banana|bbq|barbecue|hot|chili|tomato|worcestershire|hoisin|teriyaki|steak) sauce$|\btoyo$|\bsriracha$/, 16, 0, 250],
  [/\blechon sauce$|\bsarsa$/, 15, 0, 250], [/\btartar sauce$/, 15], [/\bbagoong( alamang)?$/, 17], [/\b(vinegar|suka|gravy|mustard|salsa)$/, 15, 0, 120], [/\b(dressing|hummus|guacamole)$/, 15],
  [/\bevaporated milk$/, 15.8], [/\bcoconut (milk|cream)$/, 15, 100], [/\bwhipped cream$/, 5, 150],
  [/\b(heavy|whipping|all[- ]purpose|sour|table) cream$|^(nestle )?cream$/, 15, 100, 450], [/\bcream cheese$/, 14.5, 200],
  [/\bparmesan( cheese)?$/, 5, 350], [/\b(chia|flax|sesame) ?seeds?$/, 10], [/\b(sunflower|pumpkin) seeds?$/, 9],
  [/\b(milk powder|powdered milk)$/, 7.5, 300], [/\bmilo( powder)?$/, 7, 300], [/(?<!% )\bcocoa( powder)?$/, 5.4, 180], [/\binstant coffee( powder)?$/, 3, 200],
  [/\b(flour|cornstarch)$/, 8, 300], [/\bsalt$/, 18, 0, 20], [/^(minced )?garlic$/, 8.5],
];
/** Also eaten by the bowl, so these offer spoons but don't start at one. */
const BY_THE_BOWL = [[/^(?!frozen).*\b(yogurt|yoghurt)$/, 15], [/^((rolled|instant|quick|dry) )*oats$/, 5, 300], [/^granola$/, 7.5], [/^raisins$/, 9]];
const CREAMER = /\bcreamers?\b|\bcoffee[- ]?mate\b/;

/**
 * Powders: [anywhere in the name, grams in one level tablespoon, lowest kcal per 100 g]. Brand names count, because the
 * packs often don't say powder. The kcal keep out the same drink when it is ready to drink. The first match counts.
 */
const POWDERS = [
  [/\bpowdered peanut butter\b|\bpb2\b/, 6.5, 300],
  [/^(?!.*\b(latte|cappuccino|mocha|macchiato|white)\b)nescafe (gold|classic|clasico|decaf)\b|^(kopiko|great taste) (black|granules)\b|\b(instant|soluble) coffee (powder|granules)\b/, 3],
  [/^(?!.*(\bin ?-?1\b|\bmix\b|\blatte\b|\bmilk\b)).*\binstant coffee$/, 3, 90],
  [/\bbear ?brand\b|\bbirch tree\b|\balaska fortified\b|\bnido\b|\bpowdered milk\b|\bmilk powder\b|\bfull cream milk \((anchor|birch)|\bpediasure\b/, 7.5, 380],
  [/\bcollagen\b|\bcollagold\b/, 5, 320],
  [/\bpsyllium\b|\bc-lium\b/, 5, 150],
  [/\bwhey\b|\b(protein|casein|isolate|idolate|isofit)\b|\bmass gainer\b|\bpre[- ]?workout\b|\bwheyl mocha/, 6.5, 320],
  [/\b(cocoa|cacao) powder\b/, 5.4, 180], [/\bmatcha( green tea)? powder\b/, 6, 200],
  [/\bmilo twin\b|\bovaltine\b|\b(malt|chocolate|choco|cocoa) (drink|mix)\b|\bhot (chocolate|cocoa)\b|\bchampion (powdered|twin)\b|\benergen chocolate\b|\bchoco?loate con leche\b/, 7, 290],
  [/\bcerelac\b/, 7, 380],
  [/\bcoffee\b.*\b(mix|premix|instant|[237] ?-?in ?-?1)\b|\b([237] ?-?in ?-?1|instant|premix)\b.*\b(coffee|latte|milk tea|lemon tea)\b|\blemon tea 3 in 1\b|\b3 ?in ?1 \(oldtown|\b(chekhup|my cup)\b|\bpremix milk tea\b/, 9, 270],
  [/\bnescafe\b|\bkopiko\b|\bgreat taste\b|\bsan mig (barako|super)\b|\bessenso\b|\bwhite coffee\b|\begg coffee\b|\balkaline coffee\b|\bmoringa-based coffee\b|\bcream coffee\b|\bvietnamese special coffee\b|\bca phe\b|\bcafe de luca\b|\bkopi tarik\b/, 9, 270],
  [/\b(matcha|hojicha|spanish) latte\b|\bmatcha cappuccino\b|\bcappucc?ino \(|\bamericano low-calorie\b/, 9, 360],
  [/\btang\b|\bnestea\b|\bfoster clark|\b(juice|drink|tea|lemonade) (powder|mix)\b|\binstant calamansi\b|\b(turmeric|ginger)( ginger)?( lemongrass)? tea\b|\bsalabat\b/, 12, 300],
  [/\bmagic sarap\b|\b(ajinomoto )?(umami seasoning|vetsin|msg|monosodium glutamate)\b/, 12],
  [/\b(garlic|turmeric) powder\b/, 9.5, 250], [/\b(onion|chili|chilli|paprika|pepper) powder\b/, 7.5, 200], [/\b(curry|cumin|ginger|cinnamon) powder\b/, 6.5, 200],
  [/^(ground )?(black|white) pepper$|^ground (black|white) pepper\b|^(ground )?(paprika|cinnamon|turmeric|cumin)$/, 7.5, 200],
  [/\bbaking (powder|soda)\b/, 13.8], [/\bseasoning (powder|mix)\b|\b(salted egg|flavou?ring) powder\b|\b(taco|flavor|spice|(?<!inasal )marinade|con carne) mix\b|\bsoup stock \(dasida/, 8],
  [/^(seasoned )?salt (&|and) pepper( \(|$)/, 10], [/\bcorn ?starch\b|\bpotato starch\b|\btapioca (starch|flour)\b|\bbreading mix\b|\bcrispy fry\b|\btasty boy\b|\b(chicken coating|tempura mix)\b/, 8],
  [/\bpanko\b|\bbread ?crumbs\b/, 4, 300],
];
/** Foods that share a word with a powder: snacks, desserts, dishes, and drinks that are already mixed. */
const NEVER = /\b(snacks?|bars?|cookies?|biscuits?|crackers?|wafers?|waffles?|cones?|chips?|puffs?|oats?|oatmeal|bites?|cereals?|flakes|spreads?|crunchy|goya|noodles?|creamer|nuts?|pancakes?|granola|muffins?|brownies?|donuts?|pasts?|pasta|sauce|brewed|prepared|ready to drink)\b/;
/** The same, unless the name also says it is a powder: "Ice cream (Brazilian coffee)", but not "Whey vanilla ice cream". */
const MAYBE_NOT = /\b(ice|cakes?|cand(y|ies)|crisps?|balls|nibs|pudding|jelly|yogurt|ramen|ramyeon|tarts?|bread|buns?|loaf|syrup|water|shakes?|liquid|concentrate|drip|condensed|evaporated|polvoron|pralines?|chicken|pork|beef|fish|shrimp|steak|sandwich|pizza|pop|textured|coated)\b/;
const SAYS_POWDER = /\b(powder(ed)?|whey|isolate|protein iced|seasoning|breading|coating|dasida|iced (creamy|coffee mix))\b/;
const plain = (name) => name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2019']/g, "'");

/** Grams in a tablespoon of a powder, or null. */
function powder({ name, kcal, liquid, unit }) {
  if (liquid || unit === 'ml' || unit === 'oz') return null;
  const full = plain(name);
  const row = POWDERS.find(([re, , low = 0]) => re.test(full) && (kcal === undefined || kcal > low - 0.01));
  return row && !NEVER.test(full) && (!MAYBE_NOT.test(full) || SAYS_POWDER.test(full)) ? row[1] : null;
}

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
export function tablespoon(food) {
  const { name, kcal } = food;
  const dry = powder(food);
  if (dry) return dry;
  const p = parse(name);
  if (!p) return null;
  // Creamer powder has about 550 kcal per 100 g, the liquid kind 100 to 250.
  if (CREAMER.test(p.head)) return /\b(liquid|condensed|evaporated)\b/.test(p.full) || kcal < 320 ? 15 : 6;
  return find([...TABLESPOON, ...BY_THE_BOWL], p, kcal);
}

/** Foods with a tablespoon weight that pour, so they are measured by volume instead of by weight. */
const POURED = /\b(honey|syrup|oil|vinegar|suka|gravy|ketchup|catsup|patis|toyo|sriracha|sarsa|dressing|(condensed|evaporated|coconut) milk|coconut cream|(heavy|whipping|all[- ]purpose|table) cream)$|(?<!\btartar) sauce$|^(nestle )?cream$/;
/** Drinks by the end of the name: [pattern, most kcal per 100 g, usual serving in ml]. The kcal keep out powders and mixes. */
const DRINKS = [
  [/\b(rum|whisk(e)?y|vodka|gin|brandy|tequila|lambanog|liqueur)$/, 400, 45], [/\bespresso$/, 150, 30], [/\b(wine|champagne|prosecco|sake|soju)$/, 170, 150],
  [/\b(juice|drink|beverage|tea|coffee|coffee mix|latte|cappuccino|frapp(e|uccino)|americano|macchiato|mocha|hot chocolate|salabat|sago.?t gulaman)$/, 150, 250],
  [/\b(cola|coke|pepsi|sprite|7[- ]?up|fanta|mountain dew|tru[- ]?orange|(?<!baking )soda|soft ?drinks?|lemonade|punch|kombucha|beer|lager|ale|cider|water|gatorade|pocari sweat|red bull)$/, 150, 250],
  [/\b(milk|milkshake|shake|smoothie)$/, 150, 250],
];
const OZ = 29.5735; // ml in a US fluid ounce

/** The row in DRINKS for a food, or undefined. "Milk tea with pearls" is a drink, "Tuna in water" is not. */
function drink({ name, kcal }) {
  let head = name.toLowerCase().split(/[,(/]|\s(?:with|w\/)/)[0].trim();
  if (/\s([&+]|in|and|on)\s/.test(head)) return undefined;
  for (let last; last !== head;) {
    last = head;
    head = head.replace(/\s+(\d+(\.\d+)?\s?(g|kg|ml|l|oz)|original|classic|light|max|zero|(zero|no) sugar|sugar[- ]free)$/, '');
  }
  return DRINKS.find(([re, most]) => re.test(head) && (kcal ?? 0) < most + 0.01);
}

/**
 * How a food is measured. per: grams in one of each unit it can be entered in. base: ml for liquids, g for the rest.
 * Amounts are always stored in grams. A drink counts 1 ml as 1 g; for oil or honey it comes from the weight of a tablespoon.
 */
export function measure(food) {
  const tbsp = tablespoon(food);
  const spoons = tbsp && { tsp: tbsp / 3, tbsp };
  const head = tbsp && parse(food.name)?.head;
  if (tbsp && (POURED.test(head) || (CREAMER.test(head) && tbsp === 15))) return { base: 'ml', small: true, per: { ml: tbsp / 15, oz: (tbsp / 15) * OZ, ...spoons } };
  // Packaged liquids are marked. An entry only keeps its unit, so ml or oz there says the same.
  const marked = food.liquid || food.unit === 'ml' || food.unit === 'oz';
  const row = !tbsp && (drink(food) ?? (marked && [null, 0, 250]));
  if (row) return { base: 'ml', small: row[2] < 100, serving: row[2], per: { ml: 1, oz: OZ } };
  return { base: 'g', per: { g: 1, ...spoons } };
}

/** Where a new entry starts: one tablespoon of creamer or honey, a glass of juice, 100 g of rice or yogurt. */
export function startAmount(food) {
  const { base, serving } = measure(food);
  if (food.serving) return { grams: food.serving, unit: base };
  if (serving) return { grams: serving, unit: base };
  const dry = powder(food);
  if (dry) return { grams: dry, unit: 'tbsp' };
  const p = parse(food.name);
  // Names from outside the built-in list are less predictable, so only creamers start at a spoon there.
  const spoon = p && (CREAMER.test(p.head) ? tablespoon(food) : food.source === 'bundled' ? find(TABLESPOON, p, food.kcal) : null);
  return spoon ? { grams: spoon, unit: 'tbsp' } : { grams: 100, unit: base };
}

export const UNITS = { g: 'grams', ml: 'milliliters', oz: 'fluid ounces', tsp: 'teaspoons', tbsp: 'tablespoons' };

/** "150 g", "250 ml", "12 oz (355 ml)" or "2 tsp (4 g)" for something logged. Older drinks have no unit and show ml. */
export function amount({ foodName, grams, kcal, unit }) {
  const { base, per } = measure({ name: foodName, kcal: grams ? (kcal / grams) * 100 : undefined, unit });
  const n = grams / per[base];
  const text = `${n < 10 ? Math.round(n * 10) / 10 : Math.round(n).toLocaleString('en-US')} ${base}`;
  return per[unit] && unit !== base ? `${Math.round((grams / per[unit]) * 100) / 100} ${unit} (${text})` : text;
}

/** Nutrition as listed: per 100 ml for liquids, else per 100 g. */
export function per100(food) {
  const { base, per } = measure(food), k = per[base];
  return { unit: `100 ${base}`, kcal: food.kcal * k, protein: food.protein * k, carbs: food.carbs * k, fat: food.fat * k };
}
