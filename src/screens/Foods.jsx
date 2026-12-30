import { Fragment, useEffect, useRef, useState } from 'react';
import { MEALS, forGrams, guessMeal, num, share, sumMacros } from '../lib/calc.js';
import { fmt } from '../lib/dates.js';
import { isBarcode, searchBarcode, searchLocal, searchOnline } from '../lib/foods.js';
import { go, replace, useRoute } from '../lib/router.js';
import { searchProducts, useProducts } from '../lib/products.js';
import { measure, per100, startAmount } from '../lib/spoons.js';
import { useStore } from '../lib/store.jsx';
import { Left, Mascot } from '../Scene.jsx';
import { AddTabs, Eye, Field, FoodTitle, Grams, Macros, MealPicker, Sheet, useTitle } from '../ui.jsx';

export default function Foods() {
  const { allFoods, selected, today } = useStore();
  const { params } = useRoute();
  const meal = MEALS.includes(params.get('meal')) ? params.get('meal') : undefined;
  const [q, setQ] = useState(params.get('q') ?? '');
  const [online, setOnline] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [food, setFood] = useState(null);
  const latest = useRef(q.trim());
  const term = q.trim();
  const products = useProducts();
  const local = searchLocal(allFoods, term);
  const packaged = searchProducts(products, term, allFoods);
  const known = useRef();
  known.current = local.length + packaged.length;
  const asked = params.get('q') ?? '';
  useTitle('Add food');

  async function runOnline() {
    if (!term) return;
    const mine = term;
    setLoading(true);
    setError('');
    try {
      const code = isBarcode(mine);
      const r = code ? [await searchBarcode(mine)].filter(Boolean) : await searchOnline(mine);
      if (latest.current !== mine) return; // the search text has changed since
      setOnline(r);
      if (!r.length) setError(`Open Food Facts has nothing for “${mine}”. ${code ? 'Check the number' : 'Try another name'}, or add it under New food.`);
    } catch {
      if (latest.current === mine) setError('Could not search online. Check your connection.');
    }
    if (latest.current === mine) setLoading(false);
  }

  useEffect(() => {
    latest.current = term;
    setOnline([]);
    setError('');
    setLoading(false);
    const p = new URLSearchParams({ ...(meal && { meal }), ...(term && { q: term }) });
    const t = setTimeout(() => {
      if (location.hash.startsWith('#/foods')) replace(`/foods${p.size ? `?${p}` : ''}`);
      // Not in the local list: look it up online automatically.
      if (products && !known.current && term.length >= 3) runOnline();
    }, 400);
    return () => clearTimeout(t);
  }, [term, !products]);
  useEffect(() => () => { latest.current = null; }, []);
  // A search started elsewhere (Ctrl K, back button) while this page is open.
  useEffect(() => { if (asked !== term) setQ(asked); }, [asked]);

  return (
    <main className="page narrow">
      <h1>Add food</h1>
      <AddTabs current="/foods" meal={meal} />
      {selected !== today && <p className="notice">You are logging to {fmt(selected, { weekday: 'long', month: 'long', day: 'numeric' })}.</p>}
      <section className="card">
      <form onSubmit={(e) => (e.preventDefault(), runOnline())}>
        <Field label="Food name or barcode number" type="search" enterKeyHint="search" autoFocus placeholder="adobo, rice, banana" value={q} onChange={(e) => setQ(e.target.value)} />
      </form>
      <Rows list={local} onPick={setFood} />
      <Packaged list={packaged} onPick={setFood} />
      {term && <button className="btn ghost" disabled={loading} onClick={runOnline}>{loading ? 'Searching Open Food Facts' : `Search Open Food Facts for “${term}”`}</button>}
      {error && <p role="status">{error}</p>}
      {online.length > 0 && <h2 className="rows-title">Open Food Facts</h2>}
      <Rows list={online} onPick={setFood} />
      </section>
      {food && <Portion food={food} meal={meal} onClose={() => setFood(null)} />}
    </main>
  );
}

/** Products sold in the Philippines, with the credit their license asks for. */
export const Packaged = ({ list, onPick }) => list.length > 0 && (
  <>
    <h2 className="rows-title">Products in the Philippines</h2>
    <Rows list={list} onPick={onPick} />
    {list.some(f => f.nutritionUrl) && <p className="soft credit">Additional label data from NutritionValue.org. Check your package for local differences.</p>}
    {list.some(f => !f.nutritionUrl) && <p className="soft credit">From <a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a>, under the <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">Open Database License</a>. Photos are under <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">CC BY-SA 3.0</a>. Volunteers enter these, so check the package.</p>}
  </>
);

export const Rows = ({ list, onPick }) => (
  <div className="rows">
    {list.map((f, i) => {
      const p = per100(f);
      return (
        <Fragment key={f.id ?? `${f.name}${i}`}><button type="button" onClick={() => onPick(f)}>
          <span>{f.name}<small>Protein {p.protein.toFixed(1)}, carbs {p.carbs.toFixed(1)}, fat {p.fat.toFixed(1)} g per {p.unit}</small></span>
          <b>{num(p.kcal)} kcal</b>
        </button><Eye food={f} /></Fragment>
      );
    })}
  </div>
);

export function Portion({ food, meal: preset, grams: given, onClose }) {
  const { profile, logFoods, addFood, findFood, selected, entries, targets, showToast } = useStore();
  const how = measure(food);
  const [start] = useState(() => (given ? { grams: given, unit: how.base } : startAmount(food)));
  const [text, setText] = useState(String(start.grams));
  const [unit, setUnit] = useState(start.unit);
  const [meal, setMeal] = useState(preset ?? guessMeal());
  const grams = Math.max(0, Number(text) || 0);
  const m = forGrams(food, grams);
  const eaten = sumMacros(entries);
  function log(e) {
    e.preventDefault();
    if (!grams) return;
    // Remember online foods so they show up in the normal search next time.
    if (food.source === 'openfoodfacts' && !findFood(food.name)) addFood(food);
    logFoods([{ food, grams, unit: Object.keys(how.per).length > 1 ? unit : null }], meal, selected);
    showToast(`Logged ${food.name}`);
    onClose();
    go('/');
  }
  return (
    <Sheet onClose={onClose} label={food.name} className="portion">
      <aside>
        <Mascot profile={profile} value={share(eaten.kcal, targets.kcal)} extra={share(eaten.kcal + m.kcal, targets.kcal) - share(eaten.kcal, targets.kcal)} />
        <Left eaten={eaten.kcal} extra={m.kcal} limit={targets.kcal} after />
        <Macros now={eaten} soon={m} goal={targets} />
      </aside>
      <form className="stack" onSubmit={log}>
        <FoodTitle food={food} />
        {food.estimate && <p className="soft">{food.estimate === 'menu' ? 'Estimated from similar foods, not official restaurant nutrition.' : 'Estimated from a typical recipe.'} Starts at {food.serving} g. Adjust to the edible portion, excluding bones.</p>}
        {food.nutritionUrl && <p className="soft"><a href={food.nutritionUrl} target="_blank" rel="noreferrer">NutritionValue.org label</a> · {food.serving} g per serving. Check against your pack.</p>}
        <Grams text={text} setText={setText} kcal={m.kcal} how={how} unit={unit} setUnit={setUnit} />
        <p className="soft">Protein {m.protein.toFixed(1)} g, carbs {m.carbs.toFixed(1)} g, fat {m.fat.toFixed(1)} g</p>
        <MealPicker value={meal} onChange={setMeal} />
        <div className="pair"><button type="button" className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" disabled={!grams}>Log food</button></div>
      </form>
    </Sheet>
  );
}
