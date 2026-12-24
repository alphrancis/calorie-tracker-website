import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MdAddCircleOutline, MdClose, MdDarkMode, MdLightMode, MdPhotoCamera, MdSearch } from 'react-icons/md';
import { MEALS, capitalize, num } from './lib/calc.js';
import { DRUM_PATH } from './lib/drumstick.js';
import { UNITS, unitGrams } from './lib/spoons.js';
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

export function ThemeToggle() {
  const dark = useTheme() === 'dark';
  return <button className="icon theme" onClick={toggleTheme} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}>{dark ? <MdLightMode key="sun" /> : <MdDarkMode key="moon" />}</button>;
}

/** The amount, with a slider. `text` is always grams; with `tbsp` (grams in a tablespoon) it can also be entered in spoons. */
export function Grams({ text, setText, kcal, tbsp, unit, setUnit }) {
  const grams = Math.max(0, Number(text) || 0);
  const inUnit = (u) => (text === '' ? '' : String(Math.round((grams / unitGrams(u, tbsp)) * 100) / 100));
  const [count, setCount] = useState(() => inUnit(unit)); // what is typed when measuring in spoons
  const spoons = unit !== 'g';
  const value = spoons ? count : text;
  const n = Math.max(0, Number(value) || 0), max = spoons ? 10 : 500;
  function change(v) {
    if (!spoons) return setText(v);
    setCount(v);
    setText(v === '' ? '' : String(Math.round(Math.max(0, Number(v) || 0) * unitGrams(unit, tbsp) * 100) / 100));
  }
  return (
    <>
      {tbsp && <Segmented label="Measure in" options={[['g', 'Grams'], ['tsp', 'Teaspoons'], ['tbsp', 'Tablespoons']]} value={unit} onChange={(u) => (setCount(inUnit(u)), setUnit(u))} />}
      <div className="grams">
        <label><input type="number" aria-label={`Amount in ${UNITS[unit]}`} inputMode="decimal" min="0" max={Math.floor(10000 / unitGrams(unit, tbsp))} step="any" value={value} onFocus={(e) => e.target.select()} onChange={(e) => change(e.target.value)} />{spoons ? unit : 'grams'}</label>
        <p><strong>{num(kcal)}</strong> kcal</p>
      </div>
      <input type="range" aria-label="Slide to set the amount" aria-valuetext={`${n} ${UNITS[unit]}`} min="0" max={max} step={spoons ? 0.5 : 5} value={Math.min(max, n)} style={{ '--n': Math.min(1, n / max) }} onChange={(e) => change(e.target.value)} />
      <div className="quick">{(spoons ? [0.5, 1, 1.5, 2, 3] : [50, 100, 150, 200, 250]).map((g) => <button key={g} type="button" onClick={() => change(String(g))}>{spoons ? String(g).replace('0.5', '½').replace('1.5', '1½') : g} {unit}</button>)}</div>
      {spoons && <p className="soft">About {Math.round(grams * 10) / 10} g, using level spoons.</p>}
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
    // Start in the first field, except for an amount: that is only selected once it is tapped.
    const amount = d.querySelector('.grams');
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
      onCancel={(e) => (e.preventDefault(), onClose())}
      onChange={(e) => { if (e.target.type !== 'range') typed.current = true; }}
      // Enter saves, also when no field has the focus. Not while it is held down from opening the sheet.
      onKeyDown={(e) => {
        if (e.key !== 'Enter' || e.repeat || e.target.closest('button, input, a')) return;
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
