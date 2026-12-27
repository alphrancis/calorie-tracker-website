import { useRef, useState } from 'react';
import { MEALS } from '../lib/calc.js';
import { fmt } from '../lib/dates.js';
import { readLabel } from '../lib/gemini.js';
import { fileToJpeg } from '../lib/image.js';
import { back, go, useRoute } from '../lib/router.js';
import { useStore } from '../lib/store.jsx';
import { phone } from '../lib/theme.js';
import { measure } from '../lib/spoons.js';
import { AddTabs, Field, useTitle } from '../ui.jsx';
import { Portion } from './Foods.jsx';
import { Webcam } from './Scan.jsx';

const FIELDS = [['kcal', 'Calories', 'kcal'], ['protein', 'Protein', 'g'], ['carbs', 'Carbs', 'g'], ['fat', 'Fat', 'g'], ['fiber', 'Fiber', 'g'], ['sugar', 'Sugar', 'g']];
const EMPTY = { name: '', basis: '100' };
const SIZE = 1600; // labels have small print, so the photo is sent larger than a meal photo

/** A food of your own: scan the nutrition facts or type them, as printed, and say how many grams they are for. */
export default function CustomFood() {
  const { user, addFood, findFood, selected, today, showToast } = useStore();
  const { params } = useRoute();
  const meal = MEALS.includes(params.get('meal')) ? params.get('meal') : undefined;
  const [v, setV] = useState(EMPTY);
  const [error, setError] = useState('');
  const [image, setImage] = useState(null);
  const [scan, setScan] = useState(null); // null | 'busy' | what the label said
  const [scanError, setScanError] = useState('');
  const [camera, setCamera] = useState(false);
  const [saved, setSaved] = useState(null);
  const fileRef = useRef(), nativeCam = useRef();
  useTitle('New food');
  const busy = scan === 'busy', read = scan && !busy;
  const basis = Number(v.basis) || 0;
  const drink = measure({ name: v.name, kcal: basis ? ((Number(v.kcal) || 0) * 100) / basis : 0 }).per.ml === 1; // counted as 1 g per ml

  async function scanLabel(dataUrl) {
    // The last label and its numbers stay until this scan works.
    const last = read ? { scan, image } : null;
    const failed = (message) => {
      setScan(last?.scan ?? null);
      if (last) setImage(last.image);
      setScanError(last ? `${message} Your last scan is still here.` : message);
    };
    setImage(dataUrl);
    setScan('busy');
    setScanError('');
    setError('');
    try {
      const l = await readLabel(user.uid, dataUrl);
      if (!l) return failed('No nutrition facts found in this photo. Fill the picture with the label, in good light, and try again.');
      setScan(l);
      setV((old) => ({
        // Keep a name the person typed, but not the one from the last label.
        name: old.name.trim() && old.name !== last?.scan.name ? old.name : l.name,
        basis: String(l.basis ?? ''),
        ...Object.fromEntries(FIELDS.map(([k]) => [k, l[k] === null ? '' : String(l[k])])),
      }));
    } catch (err) {
      failed(err.message);
    }
  }
  async function onFile(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    let photo;
    try { photo = await fileToJpeg(file, SIZE); } catch (err) { return setScanError(err.message); }
    scanLabel(photo);
  }
  const openCamera = () =>
    matchMedia('(pointer: coarse)').matches || !navigator.mediaDevices?.getUserMedia ? nativeCam.current.click() : setCamera(true);

  function save(e) {
    e.preventDefault();
    const name = v.name.trim();
    if (!name) return setError('Enter a name.');
    if (findFood(name)) return setError('A food with this name already exists. Pick a different name.');
    const food = { name, ...Object.fromEntries(FIELDS.map(([k]) => [k, Math.round(((Number(v[k]) || 0) * 10000) / basis) / 100])), source: 'custom' };
    addFood(food);
    showToast(`Saved ${name}`);
    if (params.get('from') === 'settings') return phone.matches ? back() : go('/settings'); // phones have a Back button and swipe, which must not lead here again
    // Ready to log one serving. A weight the person corrected counts for more than the AI's serving size.
    setSaved({ food, grams: (read && basis === scan.basis && scan.serving) || basis });
  }
  return (
    <main className="page narrow">
      <h1>Add food</h1>
      <AddTabs current="/custom-food" meal={meal} />
      {selected !== today && params.get('from') !== 'settings' && <p className="notice">You are logging to {fmt(selected, { weekday: 'long', month: 'long', day: 'numeric' })}.</p>}
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} data-testid="label" />
      <input ref={nativeCam} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
      <section className="card stack label-scan">
        <h2>Scan the nutrition facts</h2>
        {image ? <div className={`plate ${busy ? 'busy' : ''}`}><img className="label-photo" src={image} alt="The label you scanned" /></div> : <p>Photograph the label on the package. The AI copies the numbers into the form below.</p>}
        <div className="pair">
          <button className={`btn ${image ? 'ghost' : ''}`} disabled={busy} onClick={openCamera}>{busy ? 'Reading the label' : image ? 'Retake photo' : 'Take a photo'}</button>
          <button className="btn ghost" disabled={busy} onClick={() => fileRef.current.click()}>{image ? 'Choose another' : 'Choose a photo'}</button>
        </div>
        {scanError && <p className="warm" role="alert">{scanError}</p>}
      </section>
      <form className="card stack" onSubmit={save}>
        <h2>{read ? 'Check the numbers' : 'Or type them in'}</h2>
        {read && <p className="notice" role="status">Compare these with the label before saving. Anything the AI could not find is left empty.</p>}
        <Field label="Name" required maxLength={100} value={v.name} error={error} onChange={(e) => (setV({ ...v, name: e.target.value }), setError(''))} />
        <Field label="These numbers are for" suffix={drink ? 'ml' : 'g'} type="number" inputMode="decimal" min="0.1" max="10000" step="any" required value={v.basis}
          hint={read && !scan.basis ? 'The label doesn’t give the weight of a serving. Weigh one, or look for it on the front of the package.' : drink ? 'Use the serving size on the label, or 100 ml.' : 'Use the serving size on the label, or 100 g. For drinks, 1 ml is about 1 g.'}
          onChange={(e) => setV({ ...v, basis: e.target.value })} />
        <div className="cols3">
          {FIELDS.map(([k, label, unit]) => (
            <Field key={k} label={k === 'kcal' ? label : `${label} (optional)`} suffix={unit} type="number" inputMode="decimal" min="0" max={basis ? Math.ceil(k === 'kcal' ? basis * 10 : basis) : undefined} step="any"
              required={k === 'kcal'} value={v[k] ?? ''} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
          ))}
        </div>
        <button className="btn" disabled={busy}>Save food</button>
      </form>
      {camera && (
        <Webcam max={SIZE} onClose={() => setCamera(false)} onShot={(d) => (setCamera(false), scanLabel(d))}
          onFail={() => (setCamera(false), setScanError('The camera could not be opened. Allow camera access in your browser, or choose a photo.'))} />
      )}
      {saved && <Portion food={saved.food} grams={saved.grams} meal={meal} onClose={() => go(`/foods?${new URLSearchParams({ ...(meal && { meal }), q: saved.food.name })}`)} />}
    </main>
  );
}
