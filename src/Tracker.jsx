import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { MdAdd, MdArrowBackIosNew, MdBarChart, MdDashboard, MdPhotoCamera, MdRestaurant, MdSearch, MdSettings, MdTune } from 'react-icons/md';
import { num } from './lib/calc.js';
import { searchLocal } from './lib/foods.js';
import { back, go, useRoute } from './lib/router.js';
import { searchProducts, useProducts } from './lib/products.js';
import { per100 } from './lib/spoons.js';
import { StoreProvider, useStore } from './lib/store.jsx';
import { LoadBoundary, Loading } from './Loading.jsx';
import EdgeSwipe from './EdgeSwipe.jsx';
import { useLens } from './Lens.jsx';
import { Link, Logo, Sheet, ThemeToggle } from './ui.jsx';

const LOAD = {
  CustomFood: () => import('./screens/CustomFood.jsx'), Day: () => import('./screens/Day.jsx'), Foods: () => import('./screens/Foods.jsx'),
  History: () => import('./screens/History.jsx'), Plan: () => import('./screens/Plan.jsx'), Scan: () => import('./screens/Scan.jsx'), Settings: () => import('./screens/Settings.jsx'),
};
const CustomFood = lazy(LOAD.CustomFood), Day = lazy(LOAD.Day), Foods = lazy(LOAD.Foods), History = lazy(LOAD.History);
const Plan = lazy(LOAD.Plan), Scan = lazy(LOAD.Scan), Settings = lazy(LOAD.Settings);
const Portion = lazy(() => LOAD.Foods().then(m => ({ default: m.Portion })));

export default function Tracker({ user }) {
  return <StoreProvider user={user}><Suspense fallback={<Loading />}><Screens /></Suspense><SyncNotice /><Toast /></StoreProvider>;
}

const PAGES = { '/history': History, '/foods': Foods, '/custom-food': CustomFood, '/scan': Scan, '/settings': Settings, '/plan': Plan };
/** Shown in the phone toolbar once the large title has scrolled away. */
const TITLES = { '/history': 'Insights', '/settings': 'Settings', '/plan': 'Edit plan', '/foods': 'Add food', '/scan': 'Add food', '/custom-food': 'Add food' };
/** Pages with a Back button on phones; the others are one tap away in the tab bar. */
const PUSHED = ['/plan', '/foods', '/scan', '/custom-food'];

function Screens() {
  const { user, profile } = useStore();
  const { path, params } = useRoute();
  const [menu, setMenu] = useState(false);
  const [food, setFood] = useState(null);
  const ready = Boolean(user && profile?.sex);
  const [lens, lensed] = useLens();
  // The toolbar changes once the page has moved under it.
  useEffect(() => {
    const root = document.documentElement;
    const move = () => {
      root.toggleAttribute('data-scrolled', scrollY > 24);
      // The small title takes over once the large one is behind it.
      const large = document.querySelector('.page h1'), small = document.querySelector('.bar-title');
      root.toggleAttribute('data-titled', Boolean(large && small) && large.getBoundingClientRect().bottom < small.offsetTop + 22);
    };
    addEventListener('scroll', move, { passive: true });
    return () => removeEventListener('scroll', move);
  }, []);
  useEffect(() => {
    if (!ready) return;
    const key = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!document.querySelector('dialog[open]')) setMenu(true);
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [ready]);

  // Fetch the other pages once this one is up, so they still open if the connection drops.
  useEffect(() => {
    if (!ready) return;
    const all = () => Object.values(LOAD).forEach((load) => load().catch(() => {}));
    const t = setTimeout(all, 1500);
    addEventListener('online', all);
    return () => (clearTimeout(t), removeEventListener('online', all));
  }, [ready]);

  if (user === undefined || (user && profile === undefined)) return <Loading />;
  if (!profile?.sex) return <Plan first />;
  const Page = PAGES[path] ?? Day;
  const here = (...p) => (p.includes(path) ? 'page' : undefined);
  return (
    <div className="app">
      <header className="bar">
        {(PUSHED.includes(path) || params.get('from') === 'settings') && <button className="icon back phone-only" aria-label="Back" onClick={back}><MdArrowBackIosNew /></button>}
        <Link to="/" className="home"><Logo /></Link>
        {TITLES[path] && <p className="bar-title phone-only" aria-hidden="true">{TITLES[path]}</p>}
        <nav aria-label="Main" {...lensed}>
          <Link to="/" aria-current={Page === Day ? 'page' : undefined}><MdDashboard />Overview</Link>
          <Link to="/history" aria-current={here('/history')}><MdBarChart />Insights</Link>
          <Link to="/foods" className="add" aria-current={here('/foods', '/scan', '/custom-food')}><MdAdd />Add food</Link>
          <Link to="/scan" className="phone" aria-current={here('/scan')}><MdPhotoCamera />Scan</Link>
          <Link to="/settings" aria-current={here('/settings', '/plan')}><MdSettings />Settings</Link>
        </nav>
        <div className="end-tools">
          <button className="find" onClick={() => setMenu(true)} aria-label="Search, Ctrl K"><MdSearch /><kbd>Ctrl K</kbd></button>
          <ThemeToggle />
          <Account />
        </div>
      </header>
      {lens}
      {Page !== Day && <EdgeSwipe />}
      <LoadBoundary key={path}><Suspense fallback={<Loading />}><Top><Page /></Top></Suspense></LoadBoundary>
      {menu && <Menu onClose={() => setMenu(false)} onFood={(f) => (setMenu(false), setFood(f))} />}
      {food && <LoadBoundary><Suspense fallback={null}><Portion food={food} onClose={() => setFood(null)} /></Suspense></LoadBoundary>}
    </div>
  );
}

function SyncNotice() {
  const { user, profile, status, failed, online } = useStore();
  const { path } = useRoute();
  if (!user || profile === undefined) return null;
  const job = failed.find(item => !item.plan || (profile?.sex && path !== '/plan'));
  if (!job && (status === 'Synced' || status === 'Save failed')) return null;
  return (
    <div className="sync-notice" role="status">
      {job ? <>
        <span>{job.label} could not be saved.</span>
        <button disabled={!online} onClick={job.retry}>{online ? 'Retry' : 'Offline'}</button>
        <button onClick={job.dismiss}>Discard</button>
      </> : status}
    </div>
  );
}

function Account() {
  const { profile, status } = useStore();
  return <Link to="/settings" className="me" title={`${profile.name}. ${status}`} aria-label={`${profile.name}, ${status}, open settings`}>{profile.name[0].toUpperCase()}</Link>;
}

const ACTIONS = [['Overview', '/', MdDashboard], ['Scan a meal photo', '/scan', MdPhotoCamera], ['Create a food', '/custom-food', MdAdd], ['Insights', '/history', MdBarChart], ['Edit plan', '/plan', MdTune], ['Settings', '/settings', MdSettings]];

/** Ctrl K: jump to a page or log a food from anywhere. */
function Menu({ onClose, onFood }) {
  const { allFoods } = useStore();
  const products = useProducts();
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const list = useRef();
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return [
      ...ACTIONS.filter(([n]) => n.toLowerCase().includes(t)).map(([name, to, Icon]) => ({ name, Icon, run: () => (onClose(), go(to)) })),
      ...(t ? [...searchLocal(allFoods, t).slice(0, 7), ...searchProducts(products, t, allFoods, 5)].map((f) => ({ name: f.name, side: `${num(per100(f).kcal)} kcal / ${per100(f).unit}`, Icon: MdRestaurant, run: () => onFood(f) })) : []),
      ...(t.length > 1 ? [{ name: `Search all foods for “${q.trim()}”`, Icon: MdSearch, run: () => (onClose(), go(`/foods?${new URLSearchParams({ q: q.trim() })}`)) }] : []),
    ];
  }, [q, allFoods, products]);
  useEffect(() => { list.current?.children[at]?.scrollIntoView({ block: 'nearest' }); }, [at]);
  function keys(e) {
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (d && rows.length) { e.preventDefault(); setAt((at + d + rows.length) % rows.length); }
    if (e.key === 'Enter') { e.preventDefault(); rows[at]?.run(); }
  }
  return (
    <Sheet onClose={onClose} label="Search" className="menu">
      <label><MdSearch /><input autoFocus role="combobox" aria-expanded="true" aria-controls="menu-list" aria-activedescendant={rows[at] ? `menu-${at}` : undefined} aria-label="Search foods and pages" placeholder="Log a food or go to a page" value={q} onKeyDown={keys} onChange={(e) => (setQ(e.target.value), setAt(0))} /></label>
      <ul ref={list} id="menu-list" role="listbox">
        {rows.map(({ name, side, Icon, run }, i) => (
          <li key={name + i} id={`menu-${i}`} role="option" aria-selected={i === at} onPointerMove={() => setAt(i)} onClick={run}><Icon /><span>{name}</span>{side && <small>{side}</small>}</li>
        ))}
      </ul>
    </Sheet>
  );
}


function Toast() {
  const { toast, clearToast } = useStore();
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(clearToast, toast.action ? 8000 : 5000);
    return () => clearTimeout(t);
  }, [toast]);
  return (
    <div className="toast" role="status">
      {toast && (
        <p key={toast.id}>{toast.text}{toast.action && <button onClick={() => (toast.action.run(), clearToast())}>{toast.action.label}</button>}</p>
      )}
    </div>
  );
}

/** Every screen opens at the top. */
function Top({ children }) {
  useEffect(() => { scrollTo({ top: 0, behavior: 'instant' }); }, []);
  return children;
}
