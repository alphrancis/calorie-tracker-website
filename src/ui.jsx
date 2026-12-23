import { useEffect, useRef } from 'react';
import { MdAddCircleOutline, MdDarkMode, MdLightMode, MdPhotoCamera, MdSearch } from 'react-icons/md';
import { MEALS, capitalize, num } from './lib/calc.js';
import { DRUM_PATH } from './lib/drumstick.js';
import { toggleTheme, useTheme } from './lib/theme.js';
import { go } from './lib/router.js';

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

/** Grams with a slider, used when logging and when editing. */
export function Grams({ text, setText, kcal }) {
  const grams = Math.max(0, Number(text) || 0);
  return (
    <>
      <div className="grams">
        <label><input type="number" aria-label="Amount in grams" inputMode="decimal" min="0" max="10000" step="any" value={text} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} />grams</label>
        <p><strong>{num(kcal)}</strong> kcal</p>
      </div>
      <input type="range" aria-label="Slide to set the amount" min="0" max="500" step="5" value={Math.min(500, grams)} style={{ '--n': Math.min(1, grams / 500) }} onChange={(e) => setText(e.target.value)} />
      <div className="quick">{[50, 100, 150, 200, 250].map((g) => <button key={g} type="button" onClick={() => setText(String(g))}>{g} g</button>)}</div>
    </>
  );
}

export function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | Calorie Tracker` : 'Calorie Tracker';
  }, [title]);
}

export function Sheet({ onClose, label, className, children }) {
  const ref = useRef(), outside = useRef(false);
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref} aria-label={label} className={className}
      onCancel={(e) => (e.preventDefault(), onClose())}
      // Dragging out of the box ends in a click on the backdrop, so look at where the press began.
      onPointerDown={(e) => { outside.current = e.target === ref.current; }}
      onClick={(e) => e.target === ref.current && outside.current && onClose()}
    >
      <div>{children}</div>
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
  const q = meal ? `?meal=${meal}` : '';
  return (
    <nav className="tabs" aria-label="Ways to add food">
      {[['/foods', 'Search', MdSearch], ['/scan', 'Photo', MdPhotoCamera], ['/custom-food', 'New food', MdAddCircleOutline]].map(([to, text, Icon]) => (
        <Link key={to} to={to + q} aria-current={to === current ? 'page' : undefined}><Icon />{text}</Link>
      ))}
    </nav>
  );
}
