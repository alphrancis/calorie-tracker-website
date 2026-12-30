import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/styles.css';
import BuddyPicker from '../src/BuddyPicker.jsx';
import { Mascot } from '../src/Scene.jsx';
import { buddies } from '../src/lib/buddies.js';

function Demo() {
  const [profile, setProfile] = useState({ mascot: 'rice', mascotColor: 'original' });
  const [value, setValue] = useState(1300);
  return <main>
    <section className="card">
      <BuddyPicker profile={profile} onChange={(key, next) => setProfile(p => ({ ...p, [key]: next }))} />
    </section>
    <section className="card">
      <h2>{buddies[profile.mascot]}</h2>
      <Mascot profile={profile} value={value / 2000} live />
      <p>{value.toLocaleString()} / 2,000 kcal &middot; {value === 2000 ? 'Goal met' : Math.abs(2000-value) + (value > 2000 ? ' over goal' : ' left')}</p>
      <input aria-label="Calories" type="range" min="0" max="2600" step="10" value={value} onChange={e=>setValue(Number(e.target.value))}/>
      <nav>{[[1300,'Workout'],[2000,'Goal met'],[2400,'Over goal']].map(([n,label])=><button className="btn ghost small" key={n} onClick={()=>setValue(n)}>{label}</button>)}</nav>
    </section>
  </main>;
}
createRoot(document.getElementById('root')).render(<Demo />);
