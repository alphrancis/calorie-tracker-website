import { useState } from 'react';
import { MEALS } from '../lib/calc.js';
import { go, useRoute } from '../lib/router.js';
import { useStore } from '../lib/store.jsx';
import { AddTabs, Field, useTitle } from '../ui.jsx';

const FIELDS = [['kcal', 'Calories', 'kcal'], ['protein', 'Protein', 'g'], ['carbs', 'Carbs', 'g'], ['fat', 'Fat', 'g'], ['fiber', 'Fiber', 'g'], ['sugar', 'Sugar', 'g']];

export default function CustomFood() {
  const { addFood, findFood, showToast } = useStore();
  const { params } = useRoute();
  const meal = MEALS.includes(params.get('meal')) ? params.get('meal') : undefined;
  const [v, setV] = useState({ name: '' });
  const [error, setError] = useState('');
  useTitle('New food');
  function save(e) {
    e.preventDefault();
    const name = v.name.trim();
    if (!name) return setError('Enter a name.');
    if (findFood(name)) return setError('A food with this name already exists. Pick a different name.');
    addFood({ name, ...Object.fromEntries(FIELDS.map(([k]) => [k, Number(v[k]) || 0])), source: 'custom' });
    showToast(`Saved ${name}`);
    // Land on the new food, ready to log, unless it was added from Settings.
    go(params.get('from') === 'settings' ? '/settings' : `/foods?${new URLSearchParams({ ...(meal && { meal }), q: name })}`);
  }
  return (
    <main className="page narrow">
      <h1>Add food</h1>
      <AddTabs current="/custom-food" meal={meal} />
      <form className="card stack" onSubmit={save}>
        <Field label="Name" required maxLength={100} autoFocus value={v.name} error={error} onChange={(e) => (setV({ ...v, name: e.target.value }), setError(''))} />
        <p>Copy these from the package, using the values per 100 g.</p>
        <div className="cols3">
          {FIELDS.map(([k, label, unit]) => (
            <Field key={k} label={k === 'kcal' ? label : `${label} (optional)`} suffix={unit} type="number" inputMode="decimal" min="0" max={k === 'kcal' ? 1000 : 100} step="any"
              required={k === 'kcal'} value={v[k] ?? ''} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
          ))}
        </div>
        <button className="btn">Save food</button>
      </form>
    </main>
  );
}
