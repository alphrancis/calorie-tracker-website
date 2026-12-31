import BuddyPicker from '../BuddyPicker.jsx';
import { buddyFor } from '../lib/buddies.js';
import { useState, useSyncExternalStore } from 'react';
import { ACTIVITIES, GOALS, bmiInfo, macroTargets, maintenance, num } from '../lib/calc.js';
import { back, go } from '../lib/router.js';
import { useStore } from '../lib/store.jsx';
import { phone } from '../lib/theme.js';
import { Mascot } from '../Scene.jsx';
import { Field, Logo, Segmented, ThemeToggle, useTitle } from '../ui.jsx';

function subscribeToSize(listener) {
  phone.addEventListener('change', listener);
  return () => phone.removeEventListener('change', listener);
}

const RANGE = { age: [13, 100], heightCm: [120, 230], weightKg: [30, 250] };

/** All setup questions on one page, with the resulting plan updating next to them. */
export default function Plan({ first = false }) {
  const { profile, saveProfile, signOut, showToast, failed, online } = useStore();
  const rejected = failed.find(job => job.plan);
  const p = rejected ? { ...profile, ...rejected.draft } : profile;
  const [d, setD] = useState({
    mascot: p?.mascot ?? null, mascotColor: buddyFor(p ?? {}).color,
    name: p?.name ?? '', sex: p?.sex ?? null,
    age: String(p?.age ?? ''), heightCm: String(p?.heightCm ?? ''), weightKg: String(p?.weightKg ?? ''),
    activity: p?.activity ?? null, goal: p?.goal ?? null,
    know: p?.manualMaintenance != null, manual: String(p?.manualMaintenance ?? ''),
  });
  const compact = useSyncExternalStore(subscribeToSize, () => phone.matches);
  const [tried, setTried] = useState(false);
  useTitle(first ? 'Set up your plan' : 'Edit plan');
  const set = (k) => (v) => setD((o) => ({ ...o, [k]: v }));
  const bad = (k) => {
    const [lo, hi] = RANGE[k];
    const v = Number(d[k]);
    return !(d[k] && v >= lo && v <= hi) && `Enter a number from ${lo} to ${hi}.`;
  };
  const badManual = d.know && !(Number(d.manual) >= 1000 && Number(d.manual) <= 6000) && 'Enter a number from 1000 to 6000.';
  const bodyOk = !bad('age') && !bad('heightCm') && !bad('weightKg');
  const planOk = bodyOk && d.sex && d.activity && d.goal && !badManual;
  const result = {
    mascot: buddyFor(d).who, mascotColor: d.mascotColor,
    name: d.name.trim(), sex: d.sex, age: Math.round(+d.age), heightCm: +d.heightCm, weightKg: +d.weightKg,
    activity: d.activity, goal: d.goal, manualMaintenance: d.know ? Math.round(+d.manual) : null,
  };
  const numField = (k, label, suffix) => (
    <Field label={label} suffix={suffix} type="number" inputMode="decimal" step={k === 'age' ? 1 : 'any'} value={d[k]}
      error={(tried || d[k].length >= String(RANGE[k][0]).length) && bad(k)} onChange={(e) => set(k)(e.target.value)} />
  );
  const m = planOk && macroTargets(result);
  const answered = [result.name, d.sex, !bad('age'), !bad('heightCm'), !bad('weightKg'), d.activity, d.goal].filter(Boolean).length;
  const bmi = !bad('heightCm') && !bad('weightKg') && bmiInfo(+d.heightCm, +d.weightKg);

  const preview = <Mascot profile={d} value={answered / 7} />;

  const [saving, setSaving] = useState(false);
  async function save(e) {
    e.preventDefault();
    setTried(true);
    if (!planOk || !result.name) return;
    if (first) {
      setSaving(true);
      const ok = await saveProfile(result);
      setSaving(false);
      return ok && go('/');
    }
    saveProfile(result); // an edit is kept on this device at once; the notice at the top says when it could not be saved
    showToast('Plan updated');
    if (phone.matches) back(); // phones have a Back button and swipe, which must not lead here again
    else go('/settings');
  }

  return (
    <main className={first ? 'setup' : 'page'}>
      {first && <header className="land-top"><Logo /><nav><ThemeToggle /><button className="plain" onClick={signOut}>Sign out</button></nav></header>}
      <h1>{first ? 'Set up your plan' : 'Edit plan'}</h1>
      <div className="plan">
        <form className="card stack" onSubmit={save} noValidate inert={saving}>
            <Field label="Username" maxLength={40} autoComplete="nickname" autoFocus={first} value={d.name}
              error={tried && !result.name && 'Enter a username.'} hint="You can change it later in Settings." onChange={(e) => set('name')(e.target.value)} />
            <Segmented label="Biological sex (used in the calorie formula)" showLabel options={[['male', 'Male'], ['female', 'Female']]} value={d.sex} onChange={set('sex')} />
            {compact && preview}
            <BuddyPicker profile={d} onChange={(key, value) => set(key)(value)} />
            <div className="cols3">{numField('age', 'Age', 'years')}{numField('heightCm', 'Height', 'cm')}{numField('weightKg', 'Weight', 'kg')}</div>
            {bmi && <p className="soft">BMI {bmi.bmi.toFixed(1)}, {bmi.label.toLowerCase()}</p>}
            <Radios legend="Activity in a normal week" name="activity" map={ACTIVITIES} value={d.activity} onChange={set('activity')} />
            <Radios legend="Goal" name="goal" map={GOALS} value={d.goal} onChange={set('goal')} />
            <label className="check"><input type="checkbox" checked={d.know} onChange={(e) => set('know')(e.target.checked)} />I already know my maintenance calories</label>
            {d.know && <Field label="Maintenance" suffix="kcal/day" type="number" inputMode="numeric" value={d.manual} error={(tried || d.manual.length > 3) && badManual} onChange={(e) => set('manual')(e.target.value)} />}
            {tried && !(planOk && result.name) && <p className="warm" role="alert">Fill in the missing answers to save.</p>}
            {rejected && <p role="alert" className="warm">Plan could not be saved. Your answers are still here.</p>}
            <button className="btn big" disabled={saving}>{saving ? (online ? 'Saving...' : 'Waiting for connection') : rejected ? 'Retry save' : first ? 'Start tracking' : 'Save plan'}</button>
        </form>
        <aside className="card" aria-live="polite">
          {!compact && preview}
          {m ? (
            <>
              <p className="total"><strong>{num(m.kcal)}</strong> kcal a day</p>
              <p className="soft">Maintenance is {num(maintenance(result))} kcal. {GOALS[d.goal].label}.</p>
              <dl><div><dt>Protein</dt><dd>{num(m.protein)} g</dd></div><div><dt>Carbs</dt><dd>{num(m.carbs)} g</dd></div><div><dt>Fat</dt><dd>{num(m.fat)} g</dd></div></dl>
            </>
          ) : <p className="soft">{answered === 7 ? 'Enter your maintenance calories to see your plan.' : `${7 - answered} answer${answered === 6 ? '' : 's'} left until your daily calories appear here.`}</p>}
        </aside>
      </div>
    </main>
  );
}

const Radios = ({ legend, name, map, value, onChange }) => (
  <fieldset className="radios">
    <legend>{legend}</legend>
    {Object.entries(map).map(([k, o]) => (
      <label key={k}><input type="radio" name={name} checked={value === k} onChange={() => onChange(k)} /><b>{o.title}</b><span>{o.detail}</span></label>
    ))}
  </fieldset>
);
