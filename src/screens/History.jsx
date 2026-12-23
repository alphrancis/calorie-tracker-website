import { useState } from 'react';
import { MdChevronLeft, MdChevronRight, MdDeleteOutline, MdFileDownload } from 'react-icons/md';
import { num, sumMacros } from '../lib/calc.js';
import { addDays, fmt, fromKey } from '../lib/dates.js';
import { monthDays, toCsv } from '../lib/extras.js';
import { go } from '../lib/router.js';
import { useStore } from '../lib/store.jsx';
import { Scene } from '../Scene.jsx';
import { Drum, Macros, Segmented, useTitle } from '../ui.jsx';

export default function History() {
  const { days: all, allDays, showToast, totals, limit, targets, exceeded, today, selectDay } = useStore();
  const [n, setN] = useState(7);
  const [hover, setHover] = useState(-1);
  useTitle('Insights');
  const days = Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
  const logged = days.filter((d) => totals[d] > 0);
  const avg = logged.length ? logged.reduce((a, d) => a + totals[d], 0) / logged.length : 0;
  const under = logged.filter((d) => totals[d] <= limit).length;
  const open = (d) => (selectDay(d), go('/'));
  const [exporting, setExporting] = useState(false);
  async function download() {
    setExporting(true);
    const every = await allDays().catch(() => null);
    setExporting(false);
    if (!every) return showToast('Could not load all your records. Check your connection and try again.');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff', toCsv(every)], { type: 'text/csv' }));
    a.download = `calorie-tracker-${today}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const h = days[hover];
  const overDays = Object.values(exceeded).sort((a, b) => b.date.localeCompare(a.date));
  const sum = sumMacros(logged.flatMap((d) => all[d]));
  const mean = Object.fromEntries(['protein', 'carbs', 'fat'].map((k) => [k, logged.length ? sum[k] / logged.length : 0]));
  return (
    <main className="page history">
      <header className="head">
        <h1>Insights</h1>
        <div className="tools">
          <button className="btn small ghost" disabled={exporting || !Object.keys(totals).length} onClick={download}><MdFileDownload />Export CSV</button>
          <Segmented label="Period" options={[[7, '7 days'], [30, '30 days']]} value={n} onChange={(v) => (setHover(-1), setN(v))} />
        </div>
      </header>
      <dl className="stats">
        <div className="card"><dt>Average per logged day</dt><dd>{num(avg)}<em> kcal</em></dd></div>
        <div className="card"><dt>Daily limit</dt><dd>{num(limit)}<em> kcal</em></dd></div>
        <div className="card"><dt>Days within limit</dt><dd>{under}<em> of {logged.length}</em></dd></div>
      </dl>
      <section className="card chart">
        <header>
          <h2>{h ? `${fmt(h, { weekday: 'short', month: 'short', day: 'numeric' })}: ${num(totals[h] ?? 0)} kcal` : 'Calories per day'}</h2>
          <p className="legend"><i className="a" />Eaten<i className="b" />Limit<i className="c" />Over</p>
        </header>
        <Scene kind="bars" values={days.map((d) => totals[d] ?? 0)} limit={limit} onHover={setHover} onPick={(i) => open(days[i])}
          labels={days.map((d, i) => (n === 7 ? fmt(d, { weekday: 'short' }) : i % 7 === 1 ? fmt(d, { month: 'short', day: 'numeric' }) : ''))}
          fallback={<p className="soft">The 3D chart needs WebGL. The same numbers are listed below.</p>} />
      </section>
      <div className="grid two">
        <Month onOpen={open} />
        <section className="card"><header><h2>Average nutrients per logged day</h2></header><Macros now={mean} goal={targets} /></section>
        <section className="card">
          <header><h2>Days over your limit</h2>{overDays.length > 0 && <span className="soft">{overDays.length} recorded</span>}</header>
          {overDays.length === 0 && <p className="soft">When a day goes over your limit, it is saved here.</p>}
          <div className="rows tall">
            {overDays.map((x) => (
              <button key={x.date} onClick={() => open(x.date)}>
                <span>{fmt(x.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}<small>{num(x.kcal)} of {num(x.limit)} kcal</small></span>
                <b className="warm">{num(x.over)} over</b>
              </button>
            ))}
          </div>
        </section>
        <section className="card">
          <header><h2>Logged days</h2></header>
          {logged.length === 0 && <p className="soft">Nothing logged in the last {n} days.</p>}
          <div className="rows">
            {[...logged].reverse().map((d) => (
              <button key={d} onClick={() => open(d)}>
                <span>{fmt(d, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                {totals[d] > limit && <small className="warm">{num(totals[d] - limit)} over</small>}
                <b>{num(totals[d])}</b>
              </button>
            ))}
          </div>
        </section>
        <WeightTrend />
      </div>
    </main>
  );
}

/** A drumstick per day: the border shows how full the day was, a solid one means calories met. */
function Month({ onOpen }) {
  const { totals, limit, today } = useStore();
  const now = fromKey(today);
  const [back, setBack] = useState(0);
  const first = new Date(now.getFullYear(), now.getMonth() - back, 1);
  const list = monthDays(first.getFullYear(), first.getMonth());
  const cooked = list.filter((d) => d && totals[d] >= limit).length;
  return (
    <section className="card month">
      <header>
        <h2>{first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h2>
        <button className="icon" aria-label="Previous month" disabled={back >= 12} onClick={() => setBack(back + 1)}><MdChevronLeft /></button>
        <button className="icon" aria-label="Next month" disabled={!back} onClick={() => setBack(back - 1)}><MdChevronRight /></button>
      </header>
      <div className="cal">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <small key={i} aria-hidden="true">{d}</small>)}
        {list.map((d, i) => d ? (
          <button key={d} disabled={d > today} onClick={() => onOpen(d)} aria-label={`${fmt(d, { month: 'long', day: 'numeric' })}, ${num(totals[d] ?? 0)} kcal`}><Drum value={(totals[d] ?? 0) / limit} /><small>{fromKey(d).getDate()}</small></button>
        ) : <span key={i} />)}
      </div>
      <p className="soft">{cooked} chicken{cooked === 1 ? '' : 's'} cooked this month, one for each day you met your calories.</p>
    </section>
  );
}

function WeightTrend() {
  const { weights, deleteWeight } = useStore();
  const w = weights.slice(-60);
  const kgs = w.map((x) => x.kg), lo = Math.min(...kgs), hi = Math.max(...kgs), span = hi - lo || 1;
  const t = (d) => new Date(`${d}T00:00`).getTime();
  const pts = w.map((x) => [w.length > 1 ? ((t(x.date) - t(w[0].date)) / (t(w.at(-1).date) - t(w[0].date))) * 380 + 10 : 200, 110 - ((x.kg - lo) / span) * 90]);
  const diff = w.length > 1 ? Math.round((w.at(-1).kg - w[0].kg) * 10) / 10 : 0;
  return (
    <section className="card">
      <header><h2>Weight</h2>{w.length > 1 && <span className="soft">{diff > 0 ? '+' : ''}{diff} kg since {fmt(w[0].date, { month: 'short', day: 'numeric' })}</span>}</header>
      {w.length === 0 && <p className="soft">Log your weight on the overview to see it here.</p>}
      {w.length > 1 && (
        <svg className="trend" viewBox="0 0 400 124" role="img" aria-label={`Weight from ${w[0].kg} to ${w.at(-1).kg} kilograms`}>
          <polyline points={pts.map((p) => p.join()).join(' ')} />
          {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4.5" />)}
        </svg>
      )}
      {[...w].reverse().slice(0, 8).map((x) => (
        <div key={x.date} className="entry"><div>{fmt(x.date, { weekday: 'short', month: 'short', day: 'numeric' })}</div><strong>{x.kg} kg</strong><button className="icon" aria-label={`Delete weight for ${x.date}`} onClick={() => deleteWeight(x.date)}><MdDeleteOutline /></button></div>
      ))}
    </section>
  );
}
