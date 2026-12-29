import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MdAddCircleOutline, MdClose, MdDarkMode, MdLightMode, MdPhotoCamera, MdSearch, MdVisibility } from 'react-icons/md';
import { MEALS, capitalize, num } from './lib/calc.js';
import { DRUM_PATH } from './lib/drumstick.js';
import { foodPhoto } from './lib/photos.js';
import { UNITS } from './lib/spoons.js';
import { checkedPhoto } from './lib/products.js';
import { toggleTheme, useTheme } from './lib/theme.js';
import { go, useRoute } from './lib/router.js';

export const Link = ({ to, ...p }) => (
  <a href={`#${to}`} onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); go(to); } }} {...p} />
);

/** Flat drumstick: the border fills with value, and the whole shape turns orange at 1. */
export const Drum = ({ value = 0, className = '' }) => (
  <svg className={`drum ${value >= 1 ? 'met' : ''} ${className}`} viewBox="0 0 100 100" aria-hidden="true">
    <path d={DRUM_PATH} />
    {value > 0 && value < 1 && <path className="fill" d={DRUM_PATH} pathLength="1" strokeDasharray={`${value} 2`} />}
  </svg>
);

export const Logo = () => <span className="logo"><Drum value={1} />Calorie Tracker</span>;

const Google = ({ name }) => <a href={`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(name)}`} target="_blank" rel="noreferrer noopener">More photos on Google</a>;
  useEffect(() => {
    let gone = false;
    if (food.photo) checkedPhoto(food.photo).then((p) => { if (!gone) setPhoto(foodPhoto({ ...food, photo: p })); });
    return () => { gone = true; };
  }, []);

/** The photo of a food, over the page or over another sheet. It is only fetched once this opens. */
function Preview({ food, onClose }) {
  const name = food.name ?? food.foodName;
  const [photo, setPhoto] = useState(() => (food.photo ? undefined : foodPhoto(food))); // undefined while a better one is looked up
  const [state, setState] = useState('loading'); // loading | ready | failed
  return createPortal(
    <Sheet onClose={onClose} label={`Photo of ${name}`} className="preview">
      <div className="stack">
        {photo !== null && state !== 'failed' && <figure className={state}>{photo && <img src={photo.src} alt={photo.note || `Photo of ${name}`} onLoad={() => setState('ready')} onError={() => setState('failed')} />}{state === 'loading' && <i className="spin" role="status" aria-label="Loading the photo" />}</figure>}
        {photo && state === 'failed' && <p role="status">The photo could not be loaded. Check your connection.</p>}
        <div>
          <h2>{name}</h2>
          {photo?.note && state !== 'failed' && <p className="soft">{photo.note}</p>}
          {photo === null && <p className="soft">No photo yet</p>}
        </div>
        <Google name={name} />
        <button type="button" className="btn ghost cancel" onClick={onClose}>Close</button>
      </div>
    </Sheet>,
    document.body,
  );
}
/** Opens the photo of a food. It goes next to a row, never inside its button. */
export function Eye({ food }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="icon eye" aria-label={`See a photo of ${food.name ?? food.foodName}`} onClick={() => setOpen(true)}><MdVisibility /></button>
      {open && <Preview food={food} onClose={() => setOpen(false)} />}
    </>
  );
}
export const FoodTitle = ({ food }) => <header className="what"><h2>{food.name ?? food.foodName}</h2><Eye food={food} /></header>;

export function ThemeToggle() {
  const dark = useTheme() === 'dark';
  return <button className="icon theme" onClick={toggleTheme} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}>{dark ? <MdLightMode key="sun" /> : <MdDarkMode key="moon" />}</button>;
}

const SPOONS = [10, 0.5, [0.5, 1, 1.5, 2, 3]];
/** For each unit: the end of the slider, its step, and the quick amounts. */
const SCALE = { g: [500, 5, [50, 100, 150, 200, 250]], ml: [1000, 10, [100, 200, 250, 330, 500]], oz: [32, 0.5, [4, 8, 12, 16, 20]], tsp: SPOONS, tbsp: SPOONS };
const SMALL = { ml: [250, 5, [5, 15, 30, 60, 100]], oz: [8, 0.5, [0.5, 1, 1.5, 2, 4]] }; // sauces, oils and spirits

/** The amount, with a slider. `text` is always grams; `how` (from measure) says which units it can be entered in. */
export function Grams({ text, setText, kcal, how: { base, per, small }, unit, setUnit }) {
  const grams = Math.max(0, Number(text) || 0);
  const inUnit = (u) => (text === '' ? '' : String(Math.round((grams / per[u]) * 100) / 100));
  const [count, setCount] = useState(() => inUnit(unit)); // what is typed, in the chosen unit
  const [max, step, quick] = (small && SMALL[unit]) || SCALE[unit];
  const n = Math.max(0, Number(count) || 0), units = Object.keys(per), spoons = unit === 'tsp' || unit === 'tbsp';
  function change(v) {
    setCount(v);
    setText(v === '' ? '' : String(Math.round(Math.max(0, Number(v) || 0) * per[unit] * 100) / 100));
  }
  return (
    <>
      {units.length > 1 && <Segmented label="Measure in" options={units.map((u) => [u, base === 'ml' ? u : capitalize(UNITS[u])])} value={unit} onChange={(u) => (setCount(inUnit(u)), setUnit(u))} />}
      <div className="grams">
        <label><input type="number" aria-label={`Amount in ${UNITS[unit]}`} inputMode="decimal" min="0" max={Math.floor(10000 / per[unit])} step="any" value={count} onFocus={(e) => e.target.select()} onChange={(e) => change(e.target.value)} />{unit === 'g' ? 'grams' : unit}</label>
        <p><strong>{num(kcal)}</strong> kcal</p>
      </div>
      <input type="range" aria-label="Slide to set the amount" aria-valuetext={`${n} ${UNITS[unit]}`} min="0" max={max} step={step} value={Math.min(max, n)} style={{ '--n': Math.min(1, n / max) }} onChange={(e) => change(e.target.value)} />
      <div className="quick">{quick.map((g) => <button key={g} type="button" onClick={() => change(String(g))}>{String(g).replace('0.5', '½').replace('1.5', '1½')} {unit}</button>)}</div>
      {unit !== base && <p className="soft">About {Math.round((grams / per[base]) * 10) / 10} {base}{spoons ? ', using level spoons' : ''}.</p>}
    </>
  );
}

export function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | Calorie Tracker` : 'Calorie Tracker';
  }, [title]);
}

export function Sheet({ onClose, label, className, children }) {
  const ref = useRef(), outside = useRef(false), from = useRef(null), typed = useRef(false);
  // A layout effect closes the dialog while it is still on the page, so the focus goes back to what opened it.
  useLayoutEffect(() => {
    const d = ref.current;
    // Start in the first field, except for an amount, which is only selected once it is tapped, and for sheets to read.
    const amount = d.matches('.credits, .preview') || d.querySelector('.grams');
    d.firstChild.inert = Boolean(amount); // or the browser focuses it for a moment, and phones show the keyboard
    d.showModal();
    d.firstChild.inert = false;
    (amount ? d : d.querySelector('input'))?.focus();
    return () => d.close();
  }, []);
  // Phones: pull the top of the sheet down to close it.
  const pull = (e) => Math.max(0, e.clientY - from.current);
  const release = () => { from.current = null; ref.current.style.translate = ref.current.style.transition = ''; }; // springs back
  const drag = {
    onPointerDown: (e) => { if (e.target.closest('button')) return; from.current = e.clientY; ref.current.style.transition = 'none'; e.currentTarget.setPointerCapture(e.pointerId); },
    onPointerMove: (e) => { if (from.current !== null) ref.current.style.translate = `0 ${pull(e)}px`; },
    // Not after typing: only Close and Cancel throw that away.
    onPointerUp: (e) => { if (from.current === null) return; if (pull(e) > 90 && !typed.current) onClose(); else release(); },
    onPointerCancel: release,
  };
  return (
    <dialog
      ref={ref} aria-label={label} className={className} tabIndex={-1}
      // A preview on top is a sheet of its own, but its Esc and Enter pass through here.
      onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onClose(); } }}
      onChange={(e) => { if (e.target.type !== 'range') typed.current = true; }}
      // Enter saves, also when no field has the focus. Not while it is held down from opening the sheet.
      onKeyDown={(e) => {
        if (e.key !== 'Enter' || e.repeat || !ref.current.contains(e.target) || e.target.closest('button, input, a')) return;
        e.preventDefault(); // or the same press opens the sheet again
        ref.current.querySelector('form .btn:not([type=button])')?.click();
      }}
      // Dragging out of the box ends in a click on the backdrop, so look at where the press began.
      onPointerDown={(e) => { outside.current = e.target === ref.current; }}
      onClick={(e) => e.target === ref.current && outside.current && onClose()}
    >
      <div>{children}</div>
      <div className="sheet-top phone-only" {...drag}><i /><button type="button" className="icon" aria-label="Close" onClick={onClose}><MdClose /></button></div>
    </dialog>
  );
}

/** Tilts towards the pointer, with a light that follows it. */
export function Tilt({ as: T = 'div', className = '', max = 7, ...p }) {
  const move = (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect(), s = e.currentTarget.style;
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    s.setProperty('--rx', `${(0.5 - y) * max}deg`);
    s.setProperty('--ry', `${(x - 0.5) * max}deg`);
    s.setProperty('--mx', `${x * 100}%`);
    s.setProperty('--my', `${y * 100}%`);
  };
  const leave = (e) => ['--rx', '--ry'].forEach((k) => e.currentTarget.style.setProperty(k, '0deg'));
  return <T className={`tilt ${className}`} onPointerMove={move} onPointerLeave={leave} {...p} />;
}

export function Segmented({ options, value, onChange, label, showLabel }) {
  return (
    <fieldset className="seg">
      <legend className={showLabel ? '' : 'sr'}>{label}</legend>
      <div>
        {options.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>
        ))}
      </div>
    </fieldset>
  );
}
export const MealPicker = (p) => <Segmented label="Meal" showLabel options={MEALS.map((m) => [m, capitalize(m)])} {...p} />;

export function Field({ label, suffix, error, hint, className = '', ...p }) {
  return (
    <label className={`field ${className}`}>
      <span>{label}</span>
      <div><input {...p} aria-invalid={error ? true : undefined} />{suffix && <em>{suffix}</em>}</div>
      {error ? <small className="warm" role="alert">{error}</small> : hint && <small>{hint}</small>}
    </label>
  );
}

export function Macros({ now, goal, soon }) {
  return (
    <div className="macros">
      {[['protein', 'Protein'], ['carbs', 'Carbs'], ['fat', 'Fat']].map(([k, name]) => (
        <div key={k} className={k}>
          <p><span>{name}</span><b>{num(now[k])}<em> / {num(goal[k])} g</em></b></p>
          <u><i style={{ width: `${Math.min(1, now[k] / goal[k]) * 100}%` }} />{soon && <s style={{ width: `${Math.min(1, soon[k] / goal[k]) * 100}%` }} />}</u>
        </div>
      ))}
    </div>
  );
}

/** Search, photo and new food are three ways to do the same job, so they share one place. */
export function AddTabs({ current, meal }) {
  const from = useRoute().params.get('from');
  const p = new URLSearchParams({ ...(meal && { meal }), ...(from && { from }) });
  const q = p.size ? `?${p}` : '';
  return (
    <nav className="tabs" aria-label="Ways to add food">
      {[['/foods', 'Search', MdSearch], ['/scan', 'Photo', MdPhotoCamera], ['/custom-food', 'New food', MdAddCircleOutline]].map(([to, text, Icon]) => (
        <Link key={to} to={to + q} aria-current={to === current ? 'page' : undefined}><Icon />{text}</Link>
      ))}
    </nav>
  );
}
