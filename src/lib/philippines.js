/** Cooked edible weights in grams. Menu portions are illustrative, not chain specifications. */
const regional = {
  'Poqui poqui (Ilocos eggplant and eggs)': [100,'Eggplant, grilled',50,'Scrambled eggs with butter',30,'Tomato',15,'Onion',5,'Vegetable oil'],
  'Dinakdakan (Ilocos pork)': [80,'Pork ear skewer, grilled (tenga)',40,'Pork belly (liempo), grilled',15,'Onion',10,'Mayonnaise',5,'Vinegar'],
  'Bagnet with tomato and bagoong (Ilocos)': [100,'Lechon kawali',40,'Tomato',10,'Bagoong alamang'],
  'Ilocos empanada filling with longganisa': [50,'Longganisa, grilled',45,'Egg, fried',35,'Bean sprouts (togue)'],
  'Pancit Bato guisado (Bicol)': [145,'Pancit canton',30,'Cabbage',20,'Shrimp, cooked',5,'Soy sauce'],
  'Gising-gising with sitaw (Central Luzon)': [90,'Sitaw (string beans)',60,'Coconut milk',40,'Ground pork, cooked',10,'Bagoong alamang'],
  'Kapampangan sisig with chicken liver': [90,'Pork ear skewer, grilled (tenga)',25,'Chicken liver, cooked',20,'Onion',10,'Calamansi juice',5,'Vegetable oil'],
  'Pindang babi with garlic rice (Pampanga)': [95,'Tocino',150,'Garlic fried rice (sinangag)',5,'Vinegar'],
  'Ensaladang talong with salted egg': [100,'Eggplant, grilled',45,'Itlog na maalat (salted egg)',35,'Tomato',15,'Onion',5,'Vinegar'],
  'Ginataang langka with shrimp (Bicol)': [100,'Jackfruit (langka)',40,'Shrimp, cooked',55,'Coconut milk',5,'Bagoong alamang'],
  'Sinuglaw (Mindanao pork and tuna)': [100,'Kinilaw na tuna',70,'Pork belly (liempo), grilled',20,'Onion',10,'Vinegar'],
  'Sutukil platter (Cebu, fish and shrimp)': [80,'Inihaw na tilapia',100,'Sinigang na hipon',70,'Kinilaw na tuna'],
  'Humba with boiled saba (Visayas)': [130,'Pork humba',50,'Saba banana, boiled'],
  'Tortang talong with giniling': [130,'Tortang talong',55,'Ground pork, cooked',15,'Tomato'],
  'Bangus sisig with calamansi': [105,'Bangus (milkfish), fried',20,'Onion',10,'Calamansi juice',15,'Mayonnaise'],
  'Tofu sisig with onions': [120,'Tofu, firm',20,'Onion',15,'Mayonnaise',10,'Soy sauce',5,'Vegetable oil'],
  'Chicken sisig with egg': [100,'Chicken thigh, cooked',45,'Egg, fried',20,'Onion',10,'Calamansi juice',5,'Vegetable oil'],
  'Binatog (Luzon corn with coconut)': [120,'Corn, boiled',20,'Coconut meat',10,'Sugar, white'],
  'Minatamis na saging with coconut milk': [120,'Saba banana, boiled',40,'Coconut milk',15,'Sugar, white'],
  'Suman with mango (Visayas)': [90,'Suman sa ibos',90,'Mango, ripe'],
  'Ginataang mais': [60,'Corn, boiled',60,'Glutinous rice, cooked',65,'Coconut milk',15,'Sugar, white'],
};

const rice = [150,'White rice, cooked'];
const chicken = [110,'Fried chicken'];
const menu = {
  'Jollibee Chickenjoy (1 pc, meat and skin only)': chicken,
  'Jollibee Chickenjoy with rice and gravy': [...chicken,...rice,25,'Gravy'],
  'Jollibee Chickenjoy with Jolly Spaghetti': [...chicken,190,'Spaghetti, Filipino sweet style'],
  'Jollibee Jolly Spaghetti': [190,'Spaghetti, Filipino sweet style'],
  'Jollibee Burger Steak (1 pc) with rice': [110,'Burger steak with gravy',...rice],
  'Jollibee Yumburger': [95,'Hamburger (with bun)',8,'Mayonnaise'],
  'Jollibee Cheesy Yumburger': [110,'Cheeseburger (with bun)',8,'Mayonnaise'],
  'Jollibee Palabok Fiesta': [200,'Pancit palabok'],
  'Mang Inasal Chicken Inasal Paa with rice': [135,'Chicken inasal, leg quarter (paa)',...rice],
  'Mang Inasal Chicken Inasal Pecho with rice': [155,'Chicken inasal, breast (pecho)',...rice],
  'Mang Inasal Pork BBQ (2 sticks) with rice': [110,'Pork BBQ skewer',...rice],
  'Mang Inasal Pork Sisig with rice': [110,'Sisig',...rice],
  'Mang Inasal Palabok': [185,'Pancit palabok'],
  'Mang Inasal Extra Creamy Halo-Halo': [280,'Halo-halo special'],
  'Chowking Pork Chao Fan': [180,'Egg fried rice',35,'Ground pork, cooked',15,'Adobong kangkong'],
  'Chowking Siomai Chao Fan (pork, steamed)': [180,'Egg fried rice',35,'Ground pork, cooked',15,'Adobong kangkong',80,'Siomai, pork'],
  'Chowking Fried Siomai Chao Fan': [180,'Egg fried rice',35,'Ground pork, cooked',15,'Adobong kangkong',80,'Siomai, fried'],
  'Chowking Chinese-Style Fried Chicken with rice': [...chicken,...rice,20,'Gravy'],
  'Chowking Asado Siopao': [100,'Siopao asado'],
  'Chowking Pancit Canton': [200,'Pancit canton'],
  'Chowking SuperSangkap Halo-Halo': [300,'Halo-halo special'],
  'McDonald’s Chicken McDo with rice': [...chicken,...rice,25,'Gravy'],
  'McDonald’s McSpaghetti': [180,'Spaghetti, Filipino sweet style'],
  'McDonald’s Cheeseburger with fries': [115,'Cheeseburger (with bun)',80,'French fries'],
  'McDonald’s Chicken McNuggets (6 pcs, no sauce)': [100,'Chicken nuggets'],
  'KFC Philippines Original Recipe Chicken with rice': [...chicken,...rice,30,'Gravy'],
  'KFC Philippines Zinger sandwich': [175,'Chicken burger with mayo'],
};

const nutrients = ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar'];

export function philippineDishes(foods) {
  const lookup = new Map(foods.map(food => [food.name, food]));
  return Object.entries({ ...regional, ...menu }).map(([title, parts]) => {
    const dish = { name: title + ' (estimate)', serving: 0, estimate: Object.hasOwn(menu, title) ? 'menu' : 'recipe' };
    for (let i = 0; i < parts.length; i += 2) {
      const grams = parts[i], ingredient = lookup.get(parts[i + 1]);
      if (!ingredient) throw new Error('Missing ingredient for ' + title + ' - ' + parts[i + 1]);
      dish.serving += grams;
      for (const key of nutrients) dish[key] = (dish[key] ?? 0) + ingredient[key] * grams;
    }
    for (const key of nutrients) dish[key] = +(dish[key] / dish.serving).toFixed(3);
    return dish;
  });
}

export function fromPortion({ name, serving, url, photo, ...values }) {
  const food = { name, serving, photo, nutritionUrl: url };
  for (const key of nutrients) food[key] = +(100 * values[key] / serving).toFixed(3);
  return food;
}
