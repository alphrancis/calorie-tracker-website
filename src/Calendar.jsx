import { useEffect, useRef, useState } from 'react';
import { MdChevronLeft, MdChevronRight } from 'react-icons/md';
import { num } from './lib/calc.js';
import { dayKey, fmt, fromKey } from './lib/dates.js';
import { monthDays } from './lib/extras.js';
import { useStore } from './lib/store.jsx';
import { Drum } from './ui.jsx';

/** A month of days, each with a drumstick for how full it was. On phones the title opens a list of months. */
export default function Calendar({ value, min, onPick, children }) {
  const { totals, limit, today, loadFrom } = useStore();
  const [shown, setShown] = useState(value.slice(0, 7));
  const [choosing, setChoosing] = useState(false);
  const start = useRef(null);
  const [year, month] = shown.split('-').map(Number);
  const first = min.slice(0, 7), last = today.slice(0, 7);
  /** The month n months away, kept between the first and the last. */
  const at = (n) => [first, dayKey(new Date(year, month - 1 + n, 1)).slice(0, 7), last].sort()[1];
  useEffect(() => loadFrom(`${year}-01-01`), [year]); // older years are only loaded when they are looked at
  const step = choosing ? 12 : 1, unit = choosing ? 'year' : 'month';
  const part = choosing ? 4 : 7; // compare years or months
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
        <h2 aria-live="polite">{choosing ? year : fmt(`${shown}-01`, { month: 'long', year: 'numeric' })}<button type="button" className="choose phone-only" aria-label="Choose a month" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}><MdChevronRight /></button></h2>
        <div className="cal-nav">
          <button type="button" className="icon" aria-label={`Previous ${unit}`} disabled={shown.slice(0, part) <= first.slice(0, part)} onClick={() => setShown(at(-step))}><MdChevronLeft /></button>
          <button type="button" className="icon" aria-label={`Next ${unit}`} disabled={shown.slice(0, part) >= last.slice(0, part)} onClick={() => setShown(at(step))}><MdChevronRight /></button>
        </div>
      </header>
      {choosing ? (
        <div className="cal-months" {...swipe}>
          {Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`).map((m) => (
            <button key={m} type="button" disabled={m < first || m > last} aria-current={m === shown ? 'date' : undefined} onClick={() => (setShown(m), setChoosing(false))}>{fmt(`${m}-01`, { month: 'short' })}</button>
          ))}
        </div>
      ) : (
        <div className="cal" {...swipe}>
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <small key={i} aria-hidden="true">{d}</small>)}
          {list.map((d, i) => d ? (
            <button key={d} type="button" className={`${d === today ? 'today' : ''} ${totals[d] ? '' : 'empty'}`} disabled={d > today || d < min} aria-current={d === value ? 'date' : undefined} onClick={() => onPick(d)}
              aria-label={`${fmt(d, { month: 'long', day: 'numeric' })}, ${num(totals[d] ?? 0)} kcal`}><Drum value={(totals[d] ?? 0) / limit} /><small>{fromKey(d).getDate()}</small></button>
          ) : <span key={i} />)}
        </div>
      )}
      {children?.(list.filter((d) => d && totals[d] >= limit).length)}
    </>
  );
}
