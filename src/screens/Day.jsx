import { useEffect, useRef, useState } from 'react';
import { MdAdd, MdBakeryDining, MdBookmarkAdd, MdChevronLeft, MdChevronRight, MdContentCopy, MdCookie, MdDeleteOutline, MdDinnerDining, MdLocalFireDepartment, MdLunchDining, MdPhotoCamera, MdRemove, MdReplay, MdShuffle } from 'react-icons/md';
import { MEALS, capitalize, guessMeal, num, sumMacros } from '../lib/calc.js';
import { addDays, fmt, fromKey, weekOf } from '../lib/dates.js';
import { GLASS, WATER_GOAL, fastStatus, fitsIn, recentFoods, resize } from '../lib/extras.js';
import { BUNDLED } from '../lib/foods.js';
import { tablespoon, unitGrams } from '../lib/spoons.js';
import { usePhoto, useStore } from '../lib/store.jsx';
import { Chicken, Left } from '../Scene.jsx';
import { Drum, Field, Grams, Link, Macros, MealPicker, Segmented, Sheet, useTitle } from '../ui.jsx';
import Calendar from '../Calendar.jsx';
import { phone } from '../lib/theme.js';
import { Portion } from './Foods.jsx';

const FIRST = '2020-01-01';
const ICONS = { breakfast: MdBakeryDining, lunch: MdLunchDining, dinner: MdDinnerDining, snack: MdCookie };

export default function Day() {
  const { entries, profile, selected, today, targets, exceeded, selectDay } = useStore();
  const date = useRef();
  const [tab, setTab] = useState('meals'); // phones show one group at a time
  const tabs = useRef();
  const [picking, setPicking] = useState(false);
  useTitle();
  // The tabs turn to glass while they are pinned under the phone toolbar.
  useEffect(() => {
    const el = tabs.current;
    let io;
    const watch = () => {
      io?.disconnect();
      const top = parseFloat(getComputedStyle(el).top) || 0;
      io = new IntersectionObserver(([e]) => el.classList.toggle('pinned', e.intersectionRatio < 1), { rootMargin: `-${top + 1}px 0px 9999px`, threshold: [0, 1] });
      io.observe(el);
    };
    watch();
    addEventListener('resize', watch); // turning the phone moves the toolbar
    return () => (io.disconnect(), removeEventListener('resize', watch));
  }, []);
  const h = new Date().getHours();
  const hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const isToday = selected === today;
  const eaten = sumMacros(entries);
  const met = eaten.kcal >= targets.kcal;
  const over = exceeded[selected];
  return (
    <main className="page day">
      {picking && <Sheet onClose={() => setPicking(false)} label="Pick a date" className="picker"><Calendar value={selected} min={FIRST} onPick={(d) => (selectDay(d), setPicking(false))} /></Sheet>}
      <header className="head">
        <div><p className="soft">{hello}, {profile.name}</p><h1>{isToday ? 'Today' : fmt(selected, { weekday: 'long' })}</h1></div>
        {!isToday && <button className="btn small ghost phone-only" onClick={() => selectDay(today)}>Today</button>}
        <div className="day-nav">
          {!isToday && <button onClick={() => selectDay(today)}>Today</button>}
          <button aria-label="Previous day" disabled={selected <= FIRST} onClick={() => selectDay(addDays(selected, -1))}><MdChevronLeft /></button>
          <span>
            <button onClick={() => (phone.matches ? setPicking(true) : date.current.showPicker())} aria-label="Pick a date"><span>{fmt(selected, { month: 'short', day: 'numeric' })}<span className={selected.slice(0, 4) === today.slice(0, 4) ? 'year' : undefined}>, {selected.slice(0, 4)}</span></span></button>
            <input ref={date} type="date" tabIndex={-1} aria-hidden="true" min={FIRST} max={today} value={selected}
              onChange={(e) => e.target.value >= FIRST && e.target.value <= today && selectDay(e.target.value)} />
          </span>
          <button aria-label="Next day" disabled={isToday} onClick={() => selectDay(addDays(selected, 1))}><MdChevronRight /></button>
        </div>
      </header>
      <div className="grid" data-tab={tab}>
        <section className={`card sum ${over ? 'over' : ''}`}>
          <Chicken key={selected} value={eaten.kcal / targets.kcal} />
          <div className="info">
            <Left eaten={eaten.kcal} limit={targets.kcal} />
            <p className="soft">{num(eaten.kcal)} of {num(targets.kcal)} eaten, {num((eaten.kcal / targets.kcal) * 100)}%.{met && !over && ' Calories met, chicken cooked.'}</p>
            {over && <Link to="/history" className="flag"><MdLocalFireDepartment />Over your limit, saved to your records</Link>}
          </div>
          <Macros now={eaten} goal={targets} />
          <nav className="quick-add" aria-label="Add food">
            {MEALS.map((m) => { const Icon = ICONS[m]; return <Link key={m} to={`/foods?meal=${m}`}><Icon />{capitalize(m)}</Link>; })}
            <Link to="/scan"><MdPhotoCamera />Scan</Link>
          </nav>
        </section>
        <div className="day-tabs" ref={tabs}><Segmented label="Show" options={[['meals', 'Meals'], ['quick', 'Quick add'], ['progress', 'Progress']]} value={tab} onChange={setTab} /></div>
        <Week />
        <Water /><Fasting /><Weight />
        <div className="meals">{MEALS.map((m) => <Meal key={m} meal={m} list={entries.filter((e) => e.meal === m)} />)}</div>
        <div className="rail"><Fits left={targets.kcal - eaten.kcal} /><Again /><Saved /></div>
      </div>
    </main>
  );
}

function Week() {
  const { selected, today, totals, limit, streak, selectDay } = useStore();
  return (
    <section className="card weekcard">
      <header><h2>Week</h2><span className={`streak ${streak ? 'on' : ''}`}><MdLocalFireDepartment />{streak ? `${streak} day streak` : 'No streak yet'}</span></header>
      <div className="week">
        {weekOf(selected).map((k) => {
          const v = totals[k] ?? 0;
          return (
            <button key={k} disabled={k > today} aria-pressed={k === selected} onClick={() => selectDay(k)}
              aria-label={`${fmt(k, { weekday: 'long', month: 'long', day: 'numeric' })}, ${num(v)} kcal${v > limit ? ', over the limit' : ''}`}>
              <span>{fmt(k, { weekday: 'short' })} <b>{fromKey(k).getDate()}</b></span><Drum value={v / limit} /><em>{v ? num(v) : '–'}</em>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function Meal({ meal, list }) {
  const { days, selected, repeat, saveMeal } = useStore();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const title = capitalize(meal);
  const before = list.length ? [] : (days[addDays(selected, -1)] ?? []).filter((e) => e.meal === meal);
  return (
    <section className="card meal">
      <header>
        <h2>{title}</h2>
        {list.length > 0 && <span>{num(sumMacros(list).kcal)} kcal</span>}
        {list.length > 0 && <button className="icon" aria-label={`Save ${meal} as a meal`} title="Save as a meal" onClick={() => setNaming(true)}><MdBookmarkAdd /></button>}
        <Link to={`/scan?meal=${meal}`} className="icon" aria-label={`Add ${meal} from a photo`} title="Add from a photo"><MdPhotoCamera /></Link>
        <Link to={`/foods?meal=${meal}`} className="icon add" aria-label={`Add ${meal}`}><MdAdd /></Link>
      </header>
      {list.map((e) => <Entry key={e.id} e={e} />)}
      {list.length === 0 && <p className="soft">Nothing logged</p>}
      {before.length > 0 && (
        <button className="copy" onClick={() => repeat(before, meal, selected)}><MdContentCopy />Copy {before.length} item{before.length === 1 ? '' : 's'} from the day before</button>
      )}
      {naming && (
        <Sheet onClose={() => setNaming(false)} label="Save as a meal">
          <form className="stack" onSubmit={(e) => { e.preventDefault(); saveMeal(name.trim(), list); setNaming(false); setName(''); }}>
            <h2>Save as a meal</h2>
            <p className="soft">{list.map((e) => e.foodName).join(', ')}. You can log all of it again later.</p>
            <Field label="Meal name" required autoFocus maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            <div className="pair"><button type="button" className="btn ghost" onClick={() => setNaming(false)}>Cancel</button><button className="btn" disabled={!name.trim()}>Save meal</button></div>
          </form>
        </Sheet>
      )}
    </section>
  );
}

/** "2 tsp (4 g)" when it was measured in spoons, else "150 g". */
function amount(e) {
  const g = `${e.grams < 10 ? Math.round(e.grams * 10) / 10 : num(e.grams)} g`;
  const tbsp = e.unit && e.unit !== 'g' && tablespoon({ name: e.foodName, kcal: (e.kcal / e.grams) * 100 });
  return tbsp ? `${Math.round((e.grams / unitGrams(e.unit, tbsp)) * 100) / 100} ${e.unit} (${g})` : g;
}

function Entry({ e }) {
  const { deleteEntry } = useStore();
  const photo = usePhoto(e.photoId);
  const [edit, setEdit] = useState(false);
  return (
    <div className="entry">
      {photo && <img src={photo} alt="" />}
      <button className="open" onClick={() => setEdit(true)} aria-label={`Edit ${e.foodName}`}>
        <b>{e.foodName}</b>
        <small>{amount(e)} · P {num(e.protein)} · C {num(e.carbs)} · F {num(e.fat)}</small>
      </button>
      <strong>{num(e.kcal)}</strong>
      <button className="icon" aria-label={`Delete ${e.foodName}`} onClick={() => deleteEntry(e)}><MdDeleteOutline /></button>
      <MdChevronRight className="more phone-only" />
      {edit && <Edit e={e} onClose={() => setEdit(false)} onDelete={() => (setEdit(false), deleteEntry(e))} />}
    </div>
  );
}

function Edit({ e, onClose, onDelete }) {
  const { updateEntry, showToast } = useStore();
  const tbsp = tablespoon({ name: e.foodName, kcal: (e.kcal / e.grams) * 100 });
  const [unit, setUnit] = useState((tbsp && e.unit) || 'g');
  const [start] = useState(() => String(Math.round(e.grams * 100) / 100));
  const [text, setText] = useState(start);
  const [meal, setMeal] = useState(e.meal);
  // Untouched, the amount stays exactly as it was logged.
  const grams = text === start ? e.grams : Math.max(0, Number(text) || 0);
  const next = { ...resize(e, grams), ...(tbsp && { unit }) };
  return (
    <Sheet onClose={onClose} label={`Edit ${e.foodName}`}>
      <form className="stack" onSubmit={(ev) => { ev.preventDefault(); updateEntry({ ...next, meal }); showToast(`Updated ${e.foodName}`); onClose(); }}>
        <h2>{e.foodName}</h2>
        <Grams text={text} setText={setText} kcal={next.kcal} tbsp={tbsp} unit={unit} setUnit={setUnit} />
        <MealPicker value={meal} onChange={setMeal} />
        <div className="pair"><button type="button" className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" disabled={!grams}>Save changes</button></div>
        <button type="button" className="btn danger phone-only" onClick={onDelete}>Delete</button>
      </form>
    </Sheet>
  );
}

function Fits({ left }) {
  const [seed, setSeed] = useState(0);
  const [pick, setPick] = useState(null);
  const list = fitsIn(BUNDLED, left, seed);
  return (
    <section className="card">
      <header><h2>Fits in what’s left</h2>{list.length > 0 && <button className="icon" aria-label="Show other foods" onClick={() => setSeed(seed + 1)}><MdShuffle /></button>}</header>
      {list.length === 0 && <p className="soft">{left <= 0 ? 'You have reached your calories for this day.' : 'Too few calories left for a full portion.'}</p>}
      <div className="again">
        {list.map((x) => (
          <button key={x.food.name} onClick={() => setPick(x)}>
            <span>{x.food.name}<small>{x.grams} g, {num((x.food.kcal * x.grams) / 100)} kcal, {num((x.food.protein * x.grams) / 100)} g protein</small></span><MdAdd />
          </button>
        ))}
      </div>
      {pick && <Portion food={pick.food} grams={pick.grams} onClose={() => setPick(null)} />}
    </section>
  );
}

function Again() {
  const { days, selected, repeat } = useStore();
  const list = recentFoods(days, 5);
  return (
    <section className="card">
      <header><h2>Log again</h2></header>
      {list.length === 0 && <p className="soft">Foods you log will show up here.</p>}
      <div className="again">
        {list.map((e) => (
          <button key={e.id} onClick={() => repeat([{ ...e, photoId: null }], guessMeal(), selected)} aria-label={`Log ${e.foodName} again, ${num(e.grams)} grams`}>
            <span>{e.foodName}<small>{num(e.grams)} g, {num(e.kcal)} kcal</small></span><MdReplay />
          </button>
        ))}
      </div>
    </section>
  );
}

function Saved() {
  const { meals, selected, repeat, deleteMeal } = useStore();
  return (
    <section className="card">
      <header><h2>Saved meals</h2></header>
      {meals.length === 0 && <p className="soft">Use the bookmark on a meal to save it here.</p>}
      {meals.map((m) => (
        <div key={m.id} className="again saved">
          <button onClick={() => repeat(m.items, guessMeal(), selected)} aria-label={`Log ${m.name}`}>
            <span>{m.name}<small>{m.items.length} item{m.items.length === 1 ? '' : 's'}, {num(sumMacros(m.items).kcal)} kcal</small></span><MdAdd />
          </button>
          <button className="icon" aria-label={`Delete saved meal ${m.name}`} onClick={() => deleteMeal(m)}><MdDeleteOutline /></button>
        </div>
      ))}
    </section>
  );
}

function Water() {
  const { water, selected, addWater } = useStore();
  return (
    <section className="card water third" style={{ '--w': `${Math.min(1, water / WATER_GOAL) * 100}%` }}>
      <header><h2>Water</h2></header>
      <div>
        <p><strong>{num(water)}</strong> of {num(WATER_GOAL)} ml</p>
        <button className="icon" aria-label="Remove a glass" disabled={!water} onClick={() => addWater(selected, -GLASS)}><MdRemove /></button>
        <button className="icon fill" aria-label={`Add a glass, ${GLASS} ml`} onClick={() => addWater(selected, GLASS)}><MdAdd /></button>
      </div>
    </section>
  );
}

/** Overnight fasting timer. Only offered to adults. */
function Fasting() {
  const { profile, setFast } = useStore();
  const [hours, setHours] = useState(profile.fast?.hours ?? 12);
  const [now, setNow] = useState(Date.now);
  const fast = profile.fast;
  useEffect(() => {
    if (!fast) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, [fast?.start]);
  if (profile.age < 18) return null;
  const s = fast && fastStatus(fast, now);
  return (
    <section className="card fast third">
      <header><h2>Fasting timer</h2>{s && <span className="soft">{s.done ? 'Goal reached' : `Goal ${fast.hours} h`}</span>}</header>
      {s ? (
        <>
          <div><p><strong>{s.text}</strong></p><button className="btn small ghost" onClick={() => setFast(null)}>End fast</button></div>
          <u className="track"><i style={{ width: `${s.part * 100}%` }} /></u>
        </>
      ) : (
        <div><Segmented label="Fasting hours" options={[[12, '12 h'], [14, '14 h'], [16, '16 h']]} value={hours} onChange={setHours} /><button className="btn small" onClick={() => setFast({ start: Date.now(), hours })}>Start</button></div>
      )}
    </section>
  );
}

function Weight() {
  const { weights, profile, selected, saveWeight } = useStore();
  const last = weights.at(-1);
  const [text, setText] = useState('');
  const kg = Math.round(Number(text) * 10) / 10;
  return (
    <section className="card weight third">
      <header><h2>Weight</h2>{weights.length > 1 && <Link to="/history">Trend</Link>}</header>
      <div>
        <p><strong>{last?.kg ?? profile.weightKg}</strong> kg <small>{last ? fmt(last.date, { month: 'short', day: 'numeric' }) : 'from your plan'}</small></p>
        <form onSubmit={(e) => { e.preventDefault(); saveWeight(selected, kg); setText(''); }}>
          <input type="number" aria-label="Weight in kilograms" inputMode="decimal" min="30" max="250" step="any" required placeholder="kg" value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn small ghost" disabled={!(kg >= 30 && kg <= 250)}>Save</button>
        </form>
      </div>
    </section>
  );
}
