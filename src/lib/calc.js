// Port of lib/services/calorie_calc.dart and the enums in lib/models/models.dart.
export const ACTIVITIES = {
  sedentary: { factor: 1.2, title: 'Sedentary', detail: 'little/no exercise' },
  light: { factor: 1.375, title: 'Light', detail: '1-3 days/week' },
  moderate: { factor: 1.55, title: 'Moderate', detail: '3-5 days/week' },
  active: { factor: 1.725, title: 'Active', detail: '6-7 days/week' },
  veryActive: { factor: 1.9, title: 'Very active', detail: 'physical job + training' },
};

export const GOALS = {
  lose: { adjust: -500, title: 'Lose weight', label: 'Lose weight (~0.5 kg/week)', detail: '500 kcal under maintenance, about 0.5 kg a week' },
  maintain: { adjust: 0, title: 'Maintain weight', label: 'Maintain weight', detail: 'Eat at maintenance' },
  gain: { adjust: 300, title: 'Gain weight', label: 'Gain weight (lean bulk)', detail: '300 kcal over maintenance, lean bulk' },
};

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];
export const capitalize = (s) => s[0].toUpperCase() + s.slice(1);

export function guessMeal(hour = new Date().getHours()) {
  if (hour < 10) return 'breakfast';
  if (hour < 15) return 'lunch';
  if (hour >= 17 && hour < 22) return 'dinner';
  return 'snack';
}

/** Mifflin-St Jeor basal metabolic rate (kcal/day). */
export function bmr(p) {
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age;
  return p.sex === 'male' ? base + 5 : base - 161;
}

/** Maintenance calories (TDEE). A typed-in value overrides the formula. */
export const maintenance = (p) =>
  p.manualMaintenance ?? Math.round(bmr(p) * ACTIVITIES[p.activity].factor);

/** Limit after the goal adjustment. The safe floor never goes above maintenance. */
export function dailyLimit(p) {
  const m = maintenance(p);
  const floor = Math.min(p.sex === 'male' ? 1500 : 1200, m);
  return Math.max(m + GOALS[p.goal].adjust, floor);
}

/** Gram targets: protein 1.8 g/kg (max 35% of calories), fat 25%, rest carbs. */
export function macroTargets(p) {
  const kcal = dailyLimit(p);
  const protein = Math.min(1.8 * p.weightKg, (kcal * 0.35) / 4);
  const fat = (kcal * 0.25) / 9;
  const carbs = Math.max(0, (kcal - protein * 4 - fat * 9) / 4);
  return { kcal, protein, carbs, fat };
}

/** Nutrition for a portion; food values are per 100 g. */
export function forGrams(food, grams) {
  const f = grams / 100;
  return { kcal: food.kcal * f, protein: food.protein * f, carbs: food.carbs * f, fat: food.fat * f };
}

export const sumMacros = (list) =>
  list.reduce(
    (a, e) => ({ kcal: a.kcal + e.kcal, protein: a.protein + e.protein, carbs: a.carbs + e.carbs, fat: a.fat + e.fat }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );

export function bmiInfo(heightCm, weightKg) {
  const bmi = weightKg / (heightCm / 100) ** 2;
  if (bmi < 18.5) return { bmi, label: 'Underweight' };
  if (bmi < 25) return { bmi, label: 'Normal' };
  if (bmi < 30) return { bmi, label: 'Overweight' };
  return { bmi, label: 'Obese' };
}

/** Scale items so their grams add up to total, keeping proportions. */
export function rescale(items, total) {
  const sum = items.reduce((a, i) => a + i.grams, 0);
  return items.map((i) => {
    const grams = sum > 0 ? (i.grams / sum) * total : total / items.length;
    return { ...i, grams, text: String(Math.round(grams)), estimated: false };
  });
}

/** How full a day is: 1 is exactly the limit. Counts whole calories, as they are shown, so "0 left" is always full. */
export const share = (kcal, limit) => Math.round(kcal) / Math.round(limit);

/** 1267.4 → "1,267" */
export const num = (v) => Math.round(v).toLocaleString('en-US');
