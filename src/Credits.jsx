import { useEffect, useMemo, useState } from 'react';
import { PHOTOS } from './lib/photos.js';
import { loadProducts } from './lib/products.js';
import { Field, Sheet } from './ui.jsx';

const files = import.meta.glob('./data/food-photos/{credits,product-credits}.json', { import: 'default' });
/** One row for each photo, with the foods and products it is used for, by name. */
async function load() {
  const [products, ...lists] = await Promise.all([loadProducts(), ...Object.values(files).map((f) => f())]);
  const by = Object.assign({}, ...lists), foods = {};
  for (const [name, photo] of [...PHOTOS, ...products.map((p) => [p.name, p.photo])]) {
    const slug = photo?.replace('~', '');
    if (by[slug]) (foods[slug] ??= []).push(name);
  }
  return Object.entries(foods).map(([slug, names]) => ({ ...by[slug], slug, find: `${names.join(' ')} ${by[slug].by}`.toLowerCase(), foods: names.slice(0, 3).join(', ') + (names.length > 3 ? ` and ${names.length - 3} more` : '') }))
    .sort((a, b) => a.foods.localeCompare(b.foods));
}

const Out = (p) => <a target="_blank" rel="noreferrer" {...p} />;

/** Who took each photo, with the license and where it comes from. */
export default function Credits({ onClose }) {
  const [list, setList] = useState(null); // null while loading, false when it could not be loaded
  const [q, setQ] = useState('');
  useEffect(() => { load().then(setList, () => setList(false)); }, []);
  const t = q.trim().toLowerCase();
  const found = useMemo(() => (list || []).filter((c) => c.find.includes(t)), [list, t]);
  return (
    <Sheet onClose={onClose} label="Photo credits" className="credits">
      <div className="stack">
        <h2>Photo credits</h2>
        <p className="soft">Photos of packages are from <Out href="https://world.openfoodfacts.org">Open Food Facts</Out>, under <Out href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</Out>. The others are listed here. They were made smaller, and some were cropped.</p>
        <Field label="Find a food or photographer" type="search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="tall" tabIndex={-1}>
          {list === null && <p className="soft" role="status">Loading</p>}
          {list === false && <p role="status">Could not load the list. Check your connection.</p>}
          {list && !found.length && <p className="soft" role="status">Nothing found.</p>}
          <ul>
            {found.map((c) => (
              <li key={c.slug}>
                <b>{c.foods}</b>
                <small>{c.title && `“${c.title}” by `}{c.by}</small>
                <small><Out href={c.licenseUrl}>{c.license}</Out> <Out href={c.source} aria-label={`Source of the photo of ${c.foods}`}>Source</Out></small>
              </li>
            ))}
          </ul>
        </div>
        <button type="button" className="btn ghost cancel" onClick={onClose}>Close</button>
      </div>
    </Sheet>
  );
}
