import { useEffect, useRef, useState } from 'react';
import { MdClose } from 'react-icons/md';
import { MEALS, guessMeal, num, rescale, sumMacros } from '../lib/calc.js';
import { fmt } from '../lib/dates.js';
import { analyzePhoto } from '../lib/gemini.js';
import { searchLocal, searchOnline } from '../lib/foods.js';
import { fileToJpeg, thumbnail, toJpeg } from '../lib/image.js';
import { go, useRoute } from '../lib/router.js';
import { searchProducts, useProducts } from '../lib/products.js';
import { measure } from '../lib/spoons.js';
import { useStore } from '../lib/store.jsx';
import { phone } from '../lib/theme.js';
import { Packaged, Rows } from './Foods.jsx';
import { AddTabs, Eye, Field, Link, MealPicker, Segmented, Sheet, Tilt, useTitle } from '../ui.jsx';

// Keeps the photo while the user visits Settings, for example to add their own key.
let draft = null;

/** Drinks count 1 g as 1 ml, so the same number can be shown as ml. Everything else on the plate stays in grams. */
const scanUnit = (i) => (measure({ name: i.name, kcal: i.kcal ?? undefined, liquid: i.liquid }).per.ml === 1 ? 'ml' : 'g');

/** Photo → weight and hint (optional) → AI scan → check each food and its grams → log. */
export default function Scan() {
  const { user, logFoods, addFood, findFood, selected, today, entries, targets: { kcal: limit }, showToast } = useStore();
  const { params } = useRoute();
  const preset = MEALS.includes(params.get('meal')) ? params.get('meal') : draft?.meal;
  useTitle('Scan a meal');
  const [image, setImage] = useState(draft?.image ?? null);
  const [weightText, setWeightText] = useState(draft?.weightText ?? '');
  const [hint, setHint] = useState(draft?.hint ?? '');
  const [changing, setChanging] = useState(null); // id of the item whose food is being replaced
  const [mode, setMode] = useState(draft?.mode ?? localStorage.getItem('scanWeight') ?? 'ai'); // ai | manual
  const [items, setItems] = useState(null);
  const [before, setBefore] = useState(null); // results kept while scanning again, so corrections aren't lost
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [meal, setMeal] = useState(preset ?? guessMeal());
  const [camera, setCamera] = useState(false);
  const fileRef = useRef();
  const nativeCam = useRef();
  useEffect(() => { draft = null; }, []);
  // On phones the answer arrives below the screen, so go to it.
  const answer = useRef();
  useEffect(() => { if (phone.matches) answer.current?.scrollIntoView({ block: error ? 'nearest' : 'start' }); }, [!items, error]);

  const manual = mode === 'manual';
  const weight = manual && Number(weightText) > 0 ? Number(weightText) : null;
  const grams = (items ?? []).reduce((a, i) => a + i.grams, 0);
  const kcal = (items ?? []).reduce((a, i) => a + (i.kcal * i.grams) / 100, 0);
  const unknown = (items ?? []).filter((i) => i.kcal === null && i.grams > 0); // the AI gave no calories for these
  const fit = (w) => items && setItems(rescale(items, w));

  function pickMode(m) {
    if (busy || m === mode) return;
    setMode(m);
    localStorage.setItem('scanWeight', m);
    // An AI result can be fitted to a typed weight. The other way round needs a new scan.
    if (m === 'ai' && items && !items.some((i) => i.estimated)) startOver();
  }
  function startOver() {
    if (items?.length) setBefore(items);
    setItems(null);
  }
  function usePicture(dataUrl) {
    setImage(dataUrl);
    setHint('');
    setItems(null);
    setBefore(null);
    setError('');
  }
  async function onFile(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      usePicture(await fileToJpeg(file));
    } catch (err) {
      setError(err.message);
    }
  }
  // Phones open their own camera app; computers use the webcam window.
  const openCamera = () =>
    matchMedia('(pointer: coarse)').matches || !navigator.mediaDevices?.getUserMedia ? nativeCam.current.click() : setCamera(true);

  // Prefer our own database values when the AI names a food we know.
  const known = (f) => pick(findFood(f.name) ?? f);
  /** Another food in the same place on the plate: its grams stay. The old one stays on offer, in case of a wrong tap. */
  const swap = (id, food) => setItems(items.map((i) => (i.id !== id ? i : {
    ...i, ...pick(food), online: food.source === 'openfoodfacts' ? food : null, couldBe: [pick(i), ...i.couldBe].filter((o) => o.kcal !== null && !same(o, food)).slice(0, 4),
  })));

  async function scan() {
    setBusy(true);
    setError('');
    setItems(null);
    try {
      const found = (await analyzePhoto(user.uid, image, weight, hint.trim())).map((f, id) => {
        const food = known(f);
        const couldBe = f.couldBe.map(known).filter((o, i, all) => o.kcal !== null && !same(o, food) && all.findIndex((x) => same(x, o)) === i);
        return { ...food, couldBe, grams: f.grams, id, text: String(Math.round(f.grams)), estimated: weight === null };
      });
      // Make the AI's split add up to exactly what the scale said.
      setItems(weight && found.length ? rescale(found, weight) : found);
      if (found.length) setBefore(null);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  async function logAll() {
    setSaving(true);
    const thumb = await thumbnail(image).catch(() => null);
    const list = items
      .filter((i) => i.grams > 0)
      .map((i) => ({ food: pick(i), grams: i.grams, unit: scanUnit(i) === 'ml' ? 'ml' : null }));
    // Remember online foods so they show up in the normal search next time.
    const online = new Map(items.filter((i) => i.online && i.grams > 0).map((i) => [i.online.name.toLowerCase(), i.online]));
    for (const food of online.values()) if (!findFood(food.name)) addFood(food);
    logFoods(list, meal, selected, thumb);
    showToast(`Logged ${list.length} item${list.length === 1 ? '' : 's'}`);
    go('/');
  }

  const openSettings = () => { draft = { image, weightText, hint, meal, mode }; go('/settings'); };

  return (
    <main className="page scan">
      <h1>Add food</h1>
      <AddTabs current="/scan" meal={preset} />
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} data-testid="gallery" />
      <input ref={nativeCam} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
      {selected !== today && <p className="notice">You are logging to {fmt(selected, { weekday: 'long', month: 'long', day: 'numeric' })}.</p>}
      <div className="scan-cols">
        <div className="card stack">
          {image ? <Tilt className={`plate ${busy ? 'busy' : ''}`} max={12}><img className="photo" src={image} alt="Your meal" /></Tilt> : <p className="photo blank">Photograph the whole plate from above. Leave a fork or spoon in the picture so the AI can judge the size.</p>}
          {!image && <p>For packaged food, <Link to={`/custom-food${preset ? `?meal=${preset}` : ''}`}>scan the nutrition facts</Link> instead.</p>}
          <div className="pair">
            <button className={`btn ${image ? 'ghost' : ''}`} disabled={busy} onClick={openCamera}>{image ? 'Retake photo' : 'Take a photo'}</button>
            <button className="btn ghost" disabled={busy} onClick={() => fileRef.current.click()}>{image ? 'Choose another' : 'Choose a photo'}</button>
          </div>
        </div>
        <div className={`stack ${image ? 'card' : ''}`}>
          {image && (
            <form className="stack" onSubmit={(e) => (e.preventDefault(), items ? weight && fit(weight) : !busy && scan())}>
              <Segmented label="Food weight" showLabel options={[['ai', 'AI estimates it'], ['manual', 'I’ll enter it']]} value={mode} onChange={pickMode} />
              {!manual && !items && <p className="soft">The AI judges each food’s weight from the photo. You can correct every number before logging.</p>}
              {manual && <><Field
                label="Total food weight" suffix="g" type="number" inputMode="decimal" min="0" max="10000" step="any" value={weightText}
                hint="Weigh the food without the plate, or use the weight on the package. The AI splits it between the foods it finds." onChange={(e) => setWeightText(e.target.value)}
              />
              <div className="quick">
                {[100, 200, 300, 400, 500].map((g) => <button key={g} type="button" onClick={() => (setWeightText(String(g)), fit(g))}>{g} g</button>)}
              </div></>}
              {items?.length > 0 && weight && Math.abs(grams - weight) >= 1 && (
                <button type="button" className="btn ghost" onClick={() => fit(weight)}>Fit items to {num(weight)} g</button>
              )}
              {!items && <Field label="What is it? (optional)" maxLength={200} placeholder="kilawin, shirataki rice" hint="Helps with foods that look alike." value={hint} disabled={busy} onChange={(e) => setHint(e.target.value)} />}
              {!items && <button className="btn" disabled={busy || (manual && !weight)}>{busy ? 'Scanning' : manual ? (weight ? `Scan ${num(weight)} g of food` : 'Enter the weight to scan') : 'Scan and estimate weight'}</button>}
              {before && !items?.length && <button type="button" className="btn ghost" disabled={busy} onClick={() => (setItems(before), setBefore(null), setError(''))}>Back to the last results</button>}
            </form>
          )}
          {error && <p ref={answer} className="warm" role="alert">{error} <button className="plain" onClick={openSettings}>Open Settings</button></p>}
          {items?.length === 0 && <p ref={answer} role="status">No food found in this photo. Try another one, or <button className="plain" onClick={startOver}>scan again with a hint</button>.</p>}
          {items?.length > 0 && (
            <>
              <header ref={answer} className="found"><h2>{items.length} item{items.length === 1 ? '' : 's'} found</h2><span>{num(grams)} g</span></header>
              {items.some((i) => i.estimated) && <p className="notice">Amounts marked “AI estimate” are guessed from the photo. Type the real amount to correct them.</p>}
              <div>
                {items.map((i) => (
                  <div key={i.id} className="entry item">
                    <div>
                      <b>{i.name}</b><small>{i.kcal === null ? 'No calories found.' : `${num(i.kcal)} kcal per 100 ${scanUnit(i)}.`} <button className="plain" aria-label={`Change ${i.name} to another food`} onClick={() => setChanging(i.id)}>Change food</button></small>
                      {i.couldBe.length > 0 && (
                        <div className="quick" role="group" aria-label={`${i.name} could also be`}><small>Could also be</small>
                          {i.couldBe.map((o) => <button key={o.name} type="button" onClick={() => swap(i.id, o)}>{o.name}</button>)}
                        </div>
                      )}
                    </div>
                    <Eye food={i} />
                    <strong>{i.kcal === null ? '–' : num((i.kcal * i.grams) / 100)}</strong>
                    <Field
                      label={i.estimated ? 'AI estimate' : 'Amount'} className={i.estimated ? 'est' : ''} suffix={scanUnit(i)} type="number" inputMode="decimal" min="0" step="any" value={i.text}
                      onChange={(e) => {
                        const text = e.target.value;
                        setItems(items.map((x) => (x.id === i.id ? { ...x, text, grams: Math.max(0, Number(text) || 0), estimated: false } : x)));
                      }}
                    />
                    <button className="icon" aria-label={`Remove ${i.name}`} onClick={() => setItems(items.filter((x) => x.id !== i.id))}><MdClose /></button>
                  </div>
                ))}
              </div>
              <button className="btn ghost" onClick={startOver}>Scan again with a hint</button>
              <p className="soft">{num(Math.abs(limit - Math.round(sumMacros(entries).kcal + kcal)))} kcal {limit < Math.round(sumMacros(entries).kcal + kcal) ? 'over' : 'left'} after this</p>
              <MealPicker value={meal} onChange={setMeal} />
              {unknown.length > 0 && <p className="warm" role="status">Tap Change food on {unknown.map((i) => i.name).join(', ')}, or remove it, so the total is right.</p>}
              <button className="btn" disabled={grams <= 0 || saving || unknown.length > 0} onClick={logAll}>Log {num(kcal)} kcal</button>
            </>
          )}
        </div>
      </div>
      {changing !== null && <ChangeFood item={items.find((i) => i.id === changing)} onClose={() => setChanging(null)} onPick={(f) => (swap(changing, f), setChanging(null))} />}
      {camera && (
        <Webcam
          onClose={() => setCamera(false)}
          onShot={(d) => (setCamera(false), usePicture(d))}
          onFail={() => (setCamera(false), setError('The camera could not be opened. Allow camera access in your browser, or choose a photo.'))}
        />
      )}
    </main>
  );
}

const pick = ({ name, kcal, protein, carbs, fat, photo = null, liquid = false }) => ({ name, kcal, protein, carbs, fat, photo, liquid });
const same = (a, b) => a.name.toLowerCase() === b.name.toLowerCase();

/** Search for the right food when the AI named the wrong one. */
function ChangeFood({ item, onPick, onClose }) {
  const { allFoods } = useStore();
  const [q, setQ] = useState('');
  const [online, setOnline] = useState(null); // null | 'loading' | 'failed' | foods
  const term = q.trim();
  const now = useRef(term);
  now.current = term;
  const list = searchLocal(allFoods, term);
  const packaged = searchProducts(useProducts(), term, allFoods);
  const box = useRef();
  useEffect(() => { if (online) box.current.scrollTop = 0; }, [online]); // online results come first
  async function runOnline() {
    if (!term || online === 'loading') return;
    setOnline('loading');
    const r = await searchOnline(term).catch(() => 'failed');
    if (now.current === term) setOnline(r); // unless the search text has changed since
  }
  return (
    <Sheet onClose={onClose} label={`Change ${item.name}`}>
      <form className="stack" onSubmit={(e) => (e.preventDefault(), runOnline())}>
        <h2>Change {item.name}</h2>
        <Field label="What is it?" type="search" autoFocus autoComplete="off" placeholder="kilawin" value={q} onChange={(e) => (setQ(e.target.value), setOnline(null))} />
        <div className="tall" ref={box}>
          {online === 'failed' && <p role="status">Could not search online. Check your connection.</p>}
          {Array.isArray(online) && <><h2>Open Food Facts</h2>{online.length ? <Rows list={online} onPick={onPick} /> : <p role="status">Nothing found. Try another name.</p>}</>}
          {Array.isArray(online) && list.length > 0 && <h2 className="rows-title">Food list</h2>}
          <Rows list={list} onPick={onPick} />
          <Packaged list={packaged} onPick={onPick} />
          {term && !list.length && !packaged.length && <p className="soft">Not in the food list.</p>}
        </div>
        {term && !Array.isArray(online) && <button className="btn ghost" disabled={online === 'loading'}>{online === 'loading' ? 'Searching Open Food Facts' : 'Search Open Food Facts'}</button>}
        <button type="button" className="btn ghost cancel" onClick={onClose}>Cancel</button>
      </form>
    </Sheet>
  );
}

export function Webcam({ onClose, onShot, onFail, max = 1024 }) {
  const video = useRef();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let stream, gone = false;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: Math.max(1280, max) } } }).then(
      (s) => {
        if (gone) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        video.current.srcObject = s;
      },
      () => !gone && onFail(),
    );
    return () => { gone = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return (
    <Sheet onClose={onClose} label="Camera">
      <div className="stack">
        <video ref={video} autoPlay playsInline muted onLoadedData={() => setReady(true)} />
        <button className="btn" disabled={!ready} onClick={() => onShot(toJpeg(video.current, video.current.videoWidth, video.current.videoHeight, max, 0.8))}>
          {ready ? 'Take photo' : 'Starting camera'}
        </button>
        <button className="btn ghost cancel" onClick={onClose}>Cancel</button>
      </div>
    </Sheet>
  );
}
