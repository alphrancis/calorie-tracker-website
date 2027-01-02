import { buddyFor } from './lib/buddies.js';
import { useEffect, useRef, useState } from 'react';
import { MdChevronLeft, MdChevronRight } from 'react-icons/md';
import { num, share } from './lib/calc.js';
import { dayKey, fmt, fromKey } from './lib/dates.js';
import { monthDays } from './lib/extras.js';
import { useStore } from './lib/store.jsx';
import { Face } from './ui.jsx';

export const FIRST = '2015-01-01'; // the earliest day that can be opened

/** A month of days, each with a face for how full it was. The title opens the months, then switches between months and years. */
export default function Calendar({ value, onPick, children }) {
  const { profile, totals, goalFor, today, loadFrom } = useStore();
  const [shown, setShown] = useState(value.slice(0, 7));
  const [choosing, setChoosing] = useState(null); // 'months' or 'years' while one of them is listed
  const start = useRef(null);
  const [year, month] = shown.split('-').map(Number);
  const first = FIRST.slice(0, 7), last = today.slice(0, 7);
  /** The month n months away, kept between the first and the last. */
  const at = (n) => [first, dayKey(new Date(year, month - 1 + n, 1)).slice(0, 7), last].sort()[1];
  useEffect(() => loadFrom(`${year}-01-01`), [year]); // older years are only loaded when they are looked at
  const step = choosing ? 12 : 1, unit = choosing ? 'year' : 'month';
  const part = choosing ? 4 : 7; // compare years or months
  const years = Array.from({ length: last.slice(0, 4) - first.slice(0, 4) + 1 }, (_, i) => Number(first.slice(0, 4)) + i);
  const list = monthDays(year, month - 1);
  const swipe = {
    onTouchStart: (e) => { start.current = [e.touches[0].clientX, e.touches[0].clientY]; },
    onTouchEnd: (e) => {
      const x = e.changedTouches[0].clientX - start.current[0], y = e.changedTouches[0].clientY - start.current[1];
      if (Math.abs(x) > 50 && Math.abs(x) > 2 * Math.abs(y) && at(x < 0 ? step : -step).slice(0, part) !== shown.slice(0, part)) setShown(at(x < 0 ? step : -step));
    },
  };
  return (
    <>
      <header>
        <h2 aria-live="polite">{choosing === 'months' ? year : fmt(`${shown}-01`, choosing ? { month: 'long' } : { month: 'long', year: 'numeric' })}<button type="button" className="choose" aria-label={choosing === 'months' ? 'Choose a year' : 'Choose a month'} aria-expanded={Boolean(choosing)} onClick={() => setChoosing(choosing === 'months' ? 'years' : 'months')}><MdChevronRight /></button></h2>
        <div className="cal-nav">
          <button type="button" className="icon" aria-label={`Previous ${unit}`} disabled={shown.slice(0, part) <= first.slice(0, part)} onClick={() => setShown(at(-step))}><MdChevronLeft /></button>
          <button type="button" className="icon" aria-label={`Next ${unit}`} disabled={shown.slice(0, part) >= last.slice(0, part)} onClick={() => setShown(at(step))}><MdChevronRight /></button>
        </div>
      </header>
      {choosing === 'years' ? (
        <div className="cal-months" {...swipe}>
          {years.map((y) => <button key={y} type="button" aria-current={y === year ? 'date' : undefined} onClick={() => (setShown(at((y - year) * 12)), setChoosing('months'))}>{y}</button>)}
        </div>
      ) : choosing ? (
        <div className="cal-months" {...swipe}>
          {Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`).map((m) => (
            <button key={m} type="button" disabled={m < first || m > last} aria-current={m === shown ? 'date' : undefined} onClick={() => (setShown(m), setChoosing(null))}>{fmt(`${m}-01`, { month: 'short' })}</button>
          ))}
        </div>
      ) : (
        <div className="cal" {...swipe}>
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <small key={i} aria-hidden="true">{d}</small>)}
          {list.map((d, i) => d ? (
            <button key={d} type="button" className={`${d === today ? 'today' : ''} ${totals[d] ? '' : 'empty'}`} disabled={d > today || d < FIRST} aria-current={d === value ? 'date' : undefined} onClick={() => onPick(d)}
              aria-label={`${fmt(d, { month: 'long', day: 'numeric' })}, ${num(totals[d] ?? 0)} kcal`}><Face {...buddyFor(profile)} value={share(totals[d] ?? 0, goalFor(d).limit)} /><small>{fromKey(d).getDate()}</small></button>
          ) : <span key={i} />)}
        </div>
      )}
      {children?.(list.filter((d) => d && share(totals[d] ?? 0, goalFor(d).limit) >= 1).length)}
    </>
  );
}
