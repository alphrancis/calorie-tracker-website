import { buddies, buddyFor } from '../lib/buddies.js';
import { useState } from 'react';
import { MdDeleteOutline } from 'react-icons/md';
import { ACTIVITIES, GOALS, maintenance, num } from '../lib/calc.js';
import { ownKey, setKey } from '../lib/gemini.js';
import { per100 } from '../lib/spoons.js';
import { useStore } from '../lib/store.jsx';
import { useTheme } from '../lib/theme.js';
import Credits from '../Credits.jsx';
import { Field, Link, ThemeToggle, useTitle } from '../ui.jsx';

export default function Settings() {
  const { user, profile: p, limit, myFoods, deleteFood, rename, signOut, showToast, pending } = useStore();
  const [name, setName] = useState(p.name);
  const [key, setKeyText] = useState('');
  const [hasKey, setHasKey] = useState(() => Boolean(ownKey(user.uid)));
  const [credits, setCredits] = useState(false);
  const theme = useTheme();
  useTitle('Settings');
  const custom = myFoods.filter((f) => f.source === 'custom').sort((a, b) => a.name.localeCompare(b.name));
  const newName = name.trim();
  return (
    <>
    <main className="page settings">
      <h1>Settings</h1>
      <section className="card">
        <h2>Username</h2>
        <form className="inline" onSubmit={(e) => { e.preventDefault(); rename(newName); setName(newName); showToast('Username updated'); }}>
          <Field label="Your username" required maxLength={40} autoComplete="nickname" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn" disabled={!newName || newName === p.name}>Save username</button>
        </form>
      </section>
      <section className="card row">
        <div><h2>Appearance</h2><p className="soft">{theme === 'dark' ? 'Dark' : 'Light'} mode is on.</p></div>
        <ThemeToggle />
      </section>
      <section className="card">
        <h2>Plan</h2>
        <div className="stack">
          <p><b>{num(limit)} kcal a day.</b> Maintenance is {num(maintenance(p))} kcal. {GOALS[p.goal].label}.</p>
          <p className="soft">{p.age} years, {p.heightCm} cm, {p.weightKg} kg, {ACTIVITIES[p.activity].title.toLowerCase()} activity</p>
          <p>Buddy ? {buddies[buddyFor(p).who]}</p>
          <Link to="/plan" className="btn ghost">Edit plan</Link>
        </div>
      </section>
      <section className="card">
        <h2>Photo scanning</h2>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); setKey(user.uid, key); setKeyText(''); setHasKey(true); showToast('Key saved'); }}>
          <p>
            {hasKey && <b>Your own Gemini key is in use. </b>}
            Photos you scan are sent to Google Gemini. You don’t need a key to scan, but you can use your own free one from <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com</a>.
            Your key stays in this browser and is never stored in the database, so remove it on a shared computer.
          </p>
          <Field label="Gemini API key" type="password" autoComplete="off" value={key} onChange={(e) => setKeyText(e.target.value)} />
          <div className="pair">
            <button className="btn" disabled={!key.trim()}>Save key</button>
            {hasKey && <button type="button" className="btn ghost danger" onClick={() => (setKey(user.uid, ''), setHasKey(false))}>Remove key</button>}
          </div>
        </form>
      </section>
      <section className="card">
        <h2>My foods</h2>
        <div className="stack">
          {custom.length === 0 && <p className="soft">You have not added any foods yet.</p>}
          {custom.length > 0 && (
            <div>
              {custom.map((f) => (
                <div key={f.id} className="entry">
                  <div><b>{f.name}</b></div><span>{num(per100(f).kcal)} kcal per {per100(f).unit}</span>
                  <button className="icon" aria-label={`Delete ${f.name}`} onClick={() => deleteFood(f.id)}><MdDeleteOutline /></button>
                </div>
              ))}
            </div>
          )}
          <Link to="/custom-food?from=settings" className="btn ghost">Add a food</Link>
        </div>
      </section>
      <section className="card">
        <h2>Food photos</h2>
        <div className="stack">
          <p>Taken by people who share their work. Photos of packages are from Open Food Facts.</p>
          <button className="btn ghost" onClick={() => setCredits(true)}>Photo credits</button>
        </div>
      </section>
      <section className="card">
        <h2>Account</h2>
        <div className="stack">
          <p>{user.email}<br /><span className="soft">{pending ? 'Some records are waiting to be saved online.' : 'All records are saved online.'}</span></p>
          <button className="btn ghost danger" onClick={signOut}>Sign out</button>
        </div>
      </section>
    </main>
    {credits && <Credits onClose={() => setCredits(false)} />}
    </>
  );
}
