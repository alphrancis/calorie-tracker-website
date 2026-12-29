import { Fragment, useEffect, useRef, useState } from 'react';
import { MdArrowForward, MdBookmarkAdded, MdOutlineCloudDone, MdSearch } from 'react-icons/md';
import { forGrams, num } from '../lib/calc.js';
import { BUNDLED, searchLocal } from '../lib/foods.js';
import { UNITS, amount, measure, per100 } from '../lib/spoons.js';
import { Mascot } from '../Scene.jsx';
import Credits from '../Credits.jsx';
import { Eye, Face, Link, Logo, Macros, ThemeToggle, Tilt, useTitle } from '../ui.jsx';

export default function Landing() {
  useTitle();
  const root = useRef();
  const [credits, setCredits] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver((l) => l.forEach((e) => e.isIntersecting && e.target.classList.add('seen')), { threshold: 0.12 });
    root.current.querySelectorAll('.rise').forEach((e) => io.observe(e));
    // The product shot lies back, then stands up as it scrolls into view.
    const shot = root.current.querySelector('.shot3d');
    const scroll = () => {
      const p = Math.min(1, Math.max(0, (innerHeight - shot.getBoundingClientRect().top) / (innerHeight * 0.75)));
      shot.style.setProperty('--lean', 1 - p);
    };
    scroll();
    addEventListener('scroll', scroll, { passive: true });
    return () => (io.disconnect(), removeEventListener('scroll', scroll));
  }, []);
  return (
    <div className="land" ref={root}>
      <header className="land-top"><Logo /><nav><ThemeToggle /><Link to="/login">Sign in</Link><Link to="/signup" className="btn small">Create account</Link></nav></header>
      <main>
        <Hero />
        <div className="shot3d"><Shot /></div>
        <section id="features" className="bento">
          <h2 className="rise">Features</h2>
          <Tilt className="card wide rise"><Try /></Tilt>
          <Tilt className="card rise">
            <h3>Photo scan</h3>
            <p>Take a photo and the scan names each food. Let the AI estimate the weight, or type it in from your scale.</p>
            <div className="layers" aria-hidden="true"><i /><i /><i><b>Rice</b> 180 g</i><i><b>Fried egg</b> 50 g</i></div>
          </Tilt>
          <Tilt className="card rise">
            <h3>Month view</h3>
            <p>Every day gets a face. Its outline fills as you log food, and it laughs when you meet your calories.</p>
            <div className="flock" aria-hidden="true">{[1, 0.7, 1, 0.4, 1, 1, 0.85, 1, 0.6, 1, 0.9, 1, 0.3, 0].map((v, i) => <Face key={i} who={i % 2 ? 'girl' : 'boy'} value={v} />)}</div>
          </Tilt>
          <Tilt className="card third rise">
            <h3>Saved meals</h3>
            <p>Save a usual breakfast once, then log it again in one go.</p>
            <div className="chip" aria-hidden="true"><MdBookmarkAdded /><b>Tapsilog</b><span>3 items</span></div>
          </Tilt>
          <Tilt className="card third rise">
            <h3>Water, weight, fasting</h3>
            <p>A glass counter, a weight log with a trend line, and a fasting timer.</p>
            <div className="glasses" aria-hidden="true">{[1, 1, 1, 1, 1, 0, 0, 0].map((f, i) => <i key={i} className={f ? 'full' : ''} style={{ '--i': i }} />)}</div>
          </Tilt>
          <Tilt className="card third rise">
            <h3>Quick search</h3>
            <p>Press Ctrl K anywhere and type a food. Packaged food also works by barcode number.</p>
            <p className="phone-only">Tap the search button at the top and type a food. Packaged food also works by barcode number.</p>
            <div className="keys" aria-hidden="true"><kbd>Ctrl</kbd><kbd>K</kbd></div>
          </Tilt>
        </section>
        <section className="end rise">
          <MdOutlineCloudDone />
          <h2>Your records, on every device you sign in on</h2>
          <p>They are saved online under your account, and only you can open them. Entries made offline are sent when you reconnect.</p>
          <Link to="/signup" className="btn">Create account<MdArrowForward /></Link>
        </section>
      </main>
      <footer><Logo /><small>Made by Al Phrancis Josh Layug</small><small>Packaged foods from Open Food Facts</small><button className="plain" onClick={() => setCredits(true)}>Photo credits</button></footer>
      {credits && <Credits onClose={() => setCredits(false)} />}
    </div>
  );
}

const DAY = 2000, MOST = 2600;
/** The counter itself, filling on its own until the visitor takes the slider. */
function Hero() {
  const [kcal, setKcal] = useState(0);
  const auto = useRef(true);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setKcal(1300);
    const t0 = Date.now() + 700;
    const t = setInterval(() => {
      if (!auto.current) return clearInterval(t);
      const k = Math.max(0, Math.min(1, (Date.now() - t0) / 5000));
      setKcal(Math.round((k * DAY) / 10) * 10);
      if (k === 1) clearInterval(t);
    }, 50);
    return () => clearInterval(t);
  }, []);
  return (
    <section className="hero">
      <div>
        <h1>Log your meals, keep your buddy fit</h1>
        <p>The ring fills as you log food. Your buddy works out while you are within your calories, and gets chubby when you go over. Search {BUNDLED.length} built-in foods, including Filipino dishes, or photograph your plate.</p>
        <div className="cta"><Link to="/signup" className="btn">Create account<MdArrowForward /></Link><a href="#features" className="btn ghost" onClick={(e) => { e.preventDefault(); document.getElementById('features').scrollIntoView({ behavior: 'smooth' }); }}>See features</a></div>
      </div>
      <div className="demo">
        <Mascot value={kcal / DAY} live />
        <div className="card">
          <p><strong>{num(kcal)}</strong><span>of {num(DAY)} kcal</span><b>{kcal > DAY ? `${num(kcal - DAY)} over` : kcal === DAY ? 'Calories met' : `${num(DAY - kcal)} left`}</b></p>
          <input type="range" aria-label="Calories eaten, drag to fill the ring" min="0" max={MOST} step="10" value={kcal} style={{ '--n': kcal / MOST }} onChange={(e) => { auto.current = false; setKcal(+e.target.value); }} />
        </div>
      </div>
    </section>
  );
}

/** Working search on the real food list, before signing up. */
function Try() {
  const [q, setQ] = useState('adobo');
  const [food, setFood] = useState(() => searchLocal(BUNDLED, 'chicken adobo')[0]);
  const [grams, setGrams] = useState(150);
  const m = forGrams(food, grams), how = measure(food);
  const list = searchLocal(BUNDLED, q).slice(0, 4);
  return (
    <div className="try">
      <div>
        <h3>Food search</h3>
        <p>This is the real food list. Type something you ate.</p>
        <label className="search"><MdSearch /><input aria-label="Try the food search" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <div className="rows">
          {list.map((f) => <Fragment key={f.name}><button aria-pressed={f === food} onClick={() => setFood(f)}><span>{f.name}</span><b>{num(per100(f).kcal)}</b></button><Eye food={f} /></Fragment>)}
          {!list.length && <p className="soft">Not in the built-in list. With an account you can also search Open Food Facts.</p>}
        </div>
      </div>
      <div className="try-out">
        <b>{food.name}</b>
        <strong>{num(m.kcal)}<em> kcal</em></strong>
        <input type="range" aria-label={`Portion in ${UNITS[how.base]}`} aria-valuetext={amount({ foodName: food.name, grams, kcal: m.kcal })} min="10" max="500" step="10" value={grams} style={{ '--n': (grams - 10) / 490 }} onChange={(e) => setGrams(+e.target.value)} />
        <p><b>{amount({ foodName: food.name, grams, kcal: m.kcal })}</b><span>Protein {num(m.protein)} g</span><span>Carbs {num(m.carbs)} g</span><span>Fat {num(m.fat)} g</span></p>
      </div>
    </div>
  );
}

/** Product shot built from real components, with example numbers. */
function Shot() {
  return (
    <div className="shot" aria-label="Example of the overview page" role="img">
      <h3>Today<small>Example day</small></h3>
      <div className="shot-grid">
        <div className="card"><Face who="girl" value={0.63} /><p className="left"><strong>843</strong><span>kcal left</span></p></div>
        <div className="card"><Macros now={{ protein: 98, carbs: 156, fat: 42 }} goal={{ protein: 144, carbs: 280, fat: 63 }} /></div>
        <div className="card list"><h4>Lunch</h4><p>Chicken adobo<b>304</b></p><p>White rice<b>234</b></p><h4>Dinner</h4><p>Pinakbet<b>152</b></p></div>
      </div>
    </div>
  );
}
